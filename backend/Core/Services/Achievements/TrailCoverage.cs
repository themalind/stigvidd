// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;
using NetTopologySuite.Geometries.Prepared;
using NetTopologySuite.Geometries.Utilities;
using NetTopologySuite.Operation.Buffer;
using NetTopologySuite.Operation.Distance;
using NetTopologySuite.Operation.Linemerge;
using NetTopologySuite.Simplify;

namespace Core.Services.Achievements;

// keep-comment: which stretches of one trail a user's hikes covered; works on the trail cut into short pieces, in metres, returns WGS84
// keep-comment: built once per trail, so the trail is cut once however many hikes are measured
public sealed class TrailCoverage
{
    // keep-comment: short enough that a covered stretch is measured to within a few metres
    private const double PieceMetres = 5;

    // keep-comment: added to SimplifyMetres, how far a stored stretch can lie from the line it was cut from
    private const double StoredRoundingMetres = 1;

    private readonly LocalMetricProjection _projection;
    private readonly double _toleranceMetres;

    // keep-comment: stored stretches lie on the trail, so the GPS tolerance would spread them to a parallel leg
    private readonly double _storedToleranceMetres;
    private readonly double _simplifyMetres;
    private readonly IReadOnlyList<Piece> _pieces;
    private readonly double _trailMetres;

    public TrailCoverage(LineString trail, TrailProgressLimits limits)
    {
        _projection = LocalMetricProjection.CentredOn(trail.EnvelopeInternal);
        _toleranceMetres = limits.ToleranceMetres;
        _simplifyMetres = limits.SimplifyMetres;
        _storedToleranceMetres = limits.SimplifyMetres + StoredRoundingMetres;

        // keep-comment: dissolved, so a stretch the trail runs twice (out and back) is one stretch to cover
        var dissolved = _projection.Project(trail).Union();
        _pieces = Cut(dissolved);
        _trailMetres = _pieces.Sum(piece => piece.Metres);
        SimplifiedMetres = DouglasPeuckerSimplifier.Simplify(dissolved, _simplifyMetres).Length;
    }

    // keep-comment: the trail's length simplified as walked stretches are, for comparing with LongestStretchMetres
    public double SimplifiedMetres { get; }

    // keep-comment: the stretches of the trail within the tolerance of the hike's counted steps
    public MultiLineString WalkedNear(LineString hikePath, IReadOnlyList<bool> countedSteps)
    {
        var runs = CountedRuns(_projection.Project(hikePath), countedSteps).ToList();
        return ToStored(PiecesNear(runs, _toleranceMetres, endsMidPiece: true));
    }

    // keep-comment: both are stretches of this line, as WalkedNear and OntoThisLine return them
    public MultiLineString Merge(MultiLineString? covered, MultiLineString walked)
    {
        return ToStored(PiecesNear([.. Project(covered), .. Project(walked)], _storedToleranceMetres, endsMidPiece: false));
    }

    // keep-comment: 0..100 of the trail; covered is stretches of this line, as WalkedNear and OntoThisLine return them
    public decimal Percent(MultiLineString? covered)
    {
        if (_trailMetres <= 0)
        {
            return 0m;
        }

        var metres = PiecesNear(Project(covered), _storedToleranceMetres, endsMidPiece: false).Sum(piece => piece.Metres);
        return Math.Round((decimal)Math.Min(1.0, metres / _trailMetres) * 100m, 2);
    }

    // keep-comment: walked is what WalkedNear returned for the same hike and steps
    // keep-comment: lines closer together than the tolerance are one stretch, so a pause or a place where the trail crosses itself does not end it
    // keep-comment: never more than was hiked along it, so a trail with two legs side by side is not measured twice
    public double LongestStretchMetres(MultiLineString walked, LineString hikePath, IReadOnlyList<bool> countedSteps)
    {
        var lines = Project(walked);
        var steps = CountedRuns(_projection.Project(hikePath), countedSteps)
            .SelectMany(run => run.Coordinates.Zip(run.Coordinates.Skip(1)))
            .ToList();
        var stretches = new MultiLineString([.. lines]).Buffer(_toleranceMetres / 2);

        return Enumerable.Range(0, stretches.NumGeometries)
            .Select(i => PreparedGeometryFactory.Prepare(stretches.GetGeometryN(i)))
            .Select(stretch => StretchMetres([.. lines.Where(line => stretch.Contains(line.StartPoint))], steps))
            .Max();
    }

    private double StretchMetres(LineString[] lines, IReadOnlyList<(Coordinate From, Coordinate To)> steps)
    {
        // keep-comment: flat ends, so a hike that goes on past the stretch is not measured there; one that leaves sideways is, for the tolerance
        // keep-comment: prepared, since a long hike has thousands of steps to look up in it
        var alongside = PreparedGeometryFactory.Prepare(
            new MultiLineString(lines).Buffer(_toleranceMetres, new BufferParameters { EndCapStyle = EndCapStyle.Flat }));
        var hiked = steps
            .Where(step => alongside.Contains(new Point(Along(step.From, step.To, 0.5))))
            .Sum(step => step.From.Distance(step.To));

        return Math.Min(lines.Sum(line => line.Length), hiked);
    }

    // keep-comment: stretches stored against an older line of the trail, moved to this one where they lie within the tolerance
    public MultiLineString OntoThisLine(MultiLineString? coveredOnOlderLine)
    {
        return ToStored(PiecesNear(Project(coveredOnOlderLine), _toleranceMetres, endsMidPiece: false));
    }

    // keep-comment: a piece is covered when a line passes within the tolerance of its middle, alongside it rather than past an end,
    // keep-comment: so a walk that stops does not also cover the stretch beyond where it stopped
    // keep-comment: endsMidPiece: a walk ending past a piece's middle covers it; stored stretches end on piece bounds, so never set for them
    private List<Piece> PiecesNear(IReadOnlyList<LineString> lines, double toleranceMetres, bool endsMidPiece)
    {
        var usable = lines.Where(line => line.NumPoints >= 2).ToList();
        if (usable.Count == 0)
        {
            return [];
        }

        var index = new IndexedFacetDistance(new MultiLineString([.. usable]));
        var ends = usable.SelectMany(line => new[] { line.StartPoint.Coordinate, line.EndPoint.Coordinate }).ToHashSet();
        var near = new List<Piece>();

        foreach (var piece in _pieces)
        {
            var middle = new Point(piece.Middle);
            var nearest = index.NearestPoints(middle)[0];
            var metres = nearest.Distance(piece.Middle);

            if (metres <= toleranceMetres && (!ends.Contains(nearest) || (endsMidPiece && metres <= piece.Metres / 2)))
            {
                near.Add(piece);
            }
        }

        return near;
    }

    private static List<Piece> Cut(Geometry trail)
    {
        var pieces = new List<Piece>();

        foreach (var line in LinearComponentExtracter.GetLines(trail).OfType<LineString>())
        {
            var coordinates = line.Coordinates;
            for (var i = 1; i < coordinates.Length; i++)
            {
                var from = coordinates[i - 1];
                var to = coordinates[i];
                var length = from.Distance(to);
                var count = Math.Max(1, (int)Math.Ceiling(length / PieceMetres));

                for (var k = 0; k < count; k++)
                {
                    var start = Along(from, to, (double)k / count);
                    // keep-comment: to itself, not a rounding of it, so the piece joins the next one exactly
                    var end = k + 1 == count ? to : Along(from, to, (double)(k + 1) / count);
                    pieces.Add(new Piece(start, end, Along(start, end, 0.5), length / count));
                }
            }
        }

        return pieces;
    }

    private static Coordinate Along(Coordinate from, Coordinate to, double fraction)
    {
        return new Coordinate(from.X + (to.X - from.X) * fraction, from.Y + (to.Y - from.Y) * fraction);
    }

    // keep-comment: each unbroken run of counted steps as one line; a struck step splits the hike
    private static IEnumerable<LineString> CountedRuns(LineString projected, IReadOnlyList<bool> countedSteps)
    {
        var coordinates = projected.Coordinates;
        var run = new List<Coordinate>();

        for (var i = 0; i < countedSteps.Count && i + 1 < coordinates.Length; i++)
        {
            if (countedSteps[i])
            {
                if (run.Count == 0)
                {
                    run.Add(coordinates[i]);
                }

                run.Add(coordinates[i + 1]);
                continue;
            }

            if (run.Count >= 2)
            {
                yield return new LineString([.. run]);
            }

            run.Clear();
        }

        if (run.Count >= 2)
        {
            yield return new LineString([.. run]);
        }
    }

    private List<LineString> Project(MultiLineString? lines)
    {
        return lines is null ? [] : [.. lines.Geometries.OfType<LineString>().Select(_projection.Project)];
    }

    // keep-comment: adjacent covered pieces joined into lines and simplified
    private MultiLineString ToStored(IEnumerable<Piece> covered)
    {
        var merger = new LineMerger();
        foreach (var piece in covered)
        {
            merger.Add(new LineString([piece.Start, piece.End]));
        }

        var lines = merger.GetMergedLineStrings()
            .Select(line => DouglasPeuckerSimplifier.Simplify(line, _simplifyMetres))
            .OfType<LineString>()
            .Select(line => (IReadOnlyList<Coordinate>)[.. line.Coordinates.Select(_projection.Unproject)]);

        return GeoPointFactory.FromLonLatLines(lines);
    }

    private sealed record Piece(Coordinate Start, Coordinate End, Coordinate Middle, double Metres);
}

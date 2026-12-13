// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TagInput } from "./tag-input";

// The value is the wire format: a JSON array as a string, which is what the field holds
// on the trail. Parsing is forgiving because the column has held both shapes.
function renderTags(value: string) {
  const onChange = vi.fn();

  render(<TagInput value={value} onChange={onChange} />);

  return { onChange };
}

const field = () => screen.getByPlaceholderText("Add tag and press Enter");
const remove = (tag: string) => {
  const button = screen.getByText(tag).parentElement?.querySelector("button");
  if (!button) throw new Error(`expected a remove button for ${tag}`);
  return button;
};

describe("reading the stored value", () => {
  it("shows the tags in a JSON array", () => {
    renderTags('["forest","lake"]');

    expect(screen.getByText("forest")).toBeInTheDocument();
    expect(screen.getByText("lake")).toBeInTheDocument();
  });

  it("reads a bare comma-separated value too", () => {
    renderTags("forest, lake");

    expect(screen.getByText("forest")).toBeInTheDocument();
    expect(screen.getByText("lake")).toBeInTheDocument();
  });

  it("trims the whitespace around each tag", () => {
    renderTags('[ "forest" ,  "lake" ]');

    expect(screen.getByText("forest")).toBeInTheDocument();
    expect(screen.getByText("lake")).toBeInTheDocument();
  });

  it("shows nothing for an empty value", () => {
    renderTags("");

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("drops the empty entries a trailing comma leaves behind", () => {
    renderTags("forest,,lake,");

    expect(screen.getAllByRole("button")).toHaveLength(2);
  });
});

describe("adding a tag", () => {
  it("writes the value back as a JSON array", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags('["forest"]');

    await user.type(field(), "lake{Enter}");

    expect(onChange).toHaveBeenCalledWith('["forest","lake"]');
  });

  it("starts an array from an empty value", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags("");

    await user.type(field(), "forest{Enter}");

    expect(onChange).toHaveBeenCalledWith('["forest"]');
  });

  it("normalises a comma-separated value into JSON on the first edit", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags("forest, lake");

    await user.type(field(), "ridge{Enter}");

    expect(onChange).toHaveBeenCalledWith('["forest","lake","ridge"]');
  });

  it("refuses a duplicate", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags('["forest"]');

    await user.type(field(), "forest{Enter}");

    expect(onChange).not.toHaveBeenCalled();
  });

  it("refuses whitespace on its own", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags('["forest"]');

    await user.type(field(), "   {Enter}");

    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not submit the surrounding form", async () => {
    const user = userEvent.setup();
    const submit = vi.fn((e: React.SubmitEvent) => e.preventDefault());
    render(
      <form onSubmit={submit}>
        <TagInput value="" onChange={vi.fn()} />
      </form>,
    );

    await user.type(field(), "forest{Enter}");

    expect(submit).not.toHaveBeenCalled();
  });

  it("clears the field so the next tag can be typed straight away", async () => {
    const user = userEvent.setup();
    renderTags("");

    await user.type(field(), "forest{Enter}");

    expect(field()).toHaveValue("");
  });
});

describe("removing a tag", () => {
  it("writes back the remaining ones", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags('["forest","lake"]');

    await user.click(remove("forest"));

    expect(onChange).toHaveBeenCalledWith('["lake"]');
  });

  it("writes an empty array when the last one goes", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags('["forest"]');

    await user.click(remove("forest"));

    expect(onChange).toHaveBeenCalledWith("[]");
  });
});

describe("a tag that was typed but not entered", () => {
  // Save is a click, which blurs the field first. Before this the half-typed
  // tag went nowhere and the save looked like it had simply lost it.
  it("is kept when the field loses focus", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags('["forest"]');

    await user.type(field(), "lake");
    await user.tab();

    expect(onChange).toHaveBeenCalledWith('["forest","lake"]');
  });

  it("leaves the value alone when the field is empty", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags('["forest"]');

    await user.click(field());
    await user.tab();

    expect(onChange).not.toHaveBeenCalled();
  });

  it("is not added twice when Enter is pressed first", async () => {
    const user = userEvent.setup();
    const { onChange } = renderTags('["forest"]');

    await user.type(field(), "lake{Enter}");
    await user.tab();

    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

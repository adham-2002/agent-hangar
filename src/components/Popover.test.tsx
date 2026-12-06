// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, mount } from "../test-utils/mount";
import { Popover } from "./Popover";

afterEach(cleanup);

function openPopover(parentClick?: () => void) {
  const container = mount(
    <div onClick={parentClick}>
      <Popover trigger={<span>Open</span>} label="Menu">
        {() => <button type="button">Preset item</button>}
      </Popover>
    </div>,
  );
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="Menu"]')!;
  act(() => {
    trigger.click();
  });
  return { container, trigger };
}

describe("Popover", () => {
  it("renders its panel in a document.body portal outside the mount container", () => {
    const { container } = openPopover();
    const panel = document.body.querySelector('[role="dialog"]');
    expect(panel).not.toBeNull();
    expect(container.contains(panel)).toBe(false);
  });

  it("stays open on mousedown inside the portaled panel", () => {
    openPopover();
    const item = document.body.querySelector('[role="dialog"] button')!;
    act(() => {
      item.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it("closes on mousedown outside the trigger and panel", () => {
    openPopover();
    act(() => {
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it("stops clicks inside the portaled panel from bubbling to a parent onClick", () => {
    const parentClick = vi.fn();
    openPopover(parentClick);
    const item = document.body.querySelector<HTMLButtonElement>('[role="dialog"] button')!;
    act(() => {
      item.click();
    });
    expect(parentClick).not.toHaveBeenCalled();
  });

  it("closes on Escape", () => {
    openPopover();
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });
});

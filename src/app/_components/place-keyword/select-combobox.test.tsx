// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Mounted, click, mount, press, unmount } from "@/test/dom";
import { SelectCombobox } from "./select-combobox";

const OPTIONS = [
  { value: "all", label: "Toutes les sources" },
  { value: "notebooks", label: "Cahiers citoyens" },
  { value: "debate", label: "Grand Débat" },
];

let mounted: Mounted;

afterEach(() => {
  unmount(mounted);
});

async function render(defaultValue = "notebooks") {
  mounted = await mount(
    <form>
      <SelectCombobox
        id="source"
        label="Source"
        hint="Où chercher"
        name="source"
        options={OPTIONS}
        defaultValue={defaultValue}
      />
      <button type="button" id="outside">
        Ailleurs
      </button>
    </form>,
  );
}

function combobox(): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>("#source");
  if (element === null) throw new Error("combobox absent");
  return element;
}

function sent() {
  return mounted.container.querySelector<HTMLInputElement>(
    'input[name="source"]',
  )?.value;
}

function options() {
  return [...mounted.container.querySelectorAll('[role="option"]')];
}

describe("SelectCombobox", () => {
  it("relie le combobox à son étiquette, son aide et sa liste", async () => {
    await render();

    const box = combobox();
    expect(box.getAttribute("role")).toBe("combobox");
    expect(box.tabIndex).toBe(0);
    expect(box.getAttribute("aria-haspopup")).toBe("listbox");
    expect(box.getAttribute("aria-expanded")).toBe("false");
    expect(box.getAttribute("aria-controls")).toBe("source-listbox");
    expect(
      document.getElementById(box.getAttribute("aria-labelledby") ?? "")
        ?.textContent,
    ).toBe("SourceOù chercher");
    expect(box.textContent).toBe("Cahiers citoyens");
    expect(sent()).toBe("notebooks");
  });

  it("prend la première option pour une valeur inconnue", async () => {
    await render("archives");

    expect(combobox().textContent).toBe("Toutes les sources");
    expect(sent()).toBe("all");
  });

  it("s'ouvre sur l'option choisie et se parcourt au clavier", async () => {
    await render();

    await press(combobox(), "ArrowDown");
    expect(combobox().getAttribute("aria-expanded")).toBe("true");
    expect(combobox().getAttribute("aria-activedescendant")).toBe(
      "source-option-1",
    );
    expect(options()[1].getAttribute("aria-selected")).toBe("true");

    await press(combobox(), "ArrowDown");
    const enter = await press(combobox(), "Enter");
    expect(enter.defaultPrevented).toBe(true);
    expect(combobox().getAttribute("aria-expanded")).toBe("false");
    expect(combobox().hasAttribute("aria-activedescendant")).toBe(false);
    expect(combobox().textContent).toBe("Grand Débat");
    expect(sent()).toBe("debate");
  });

  it("choisit à Tab sans retenir le focus", async () => {
    await render();

    await press(combobox(), "End");
    const tab = await press(combobox(), "Tab");
    expect(tab.defaultPrevented).toBe(false);
    expect(sent()).toBe("debate");
  });

  it("ferme sans changer le choix à Échap", async () => {
    await render();

    await press(combobox(), "Home");
    await press(combobox(), "Escape");
    expect(combobox().getAttribute("aria-expanded")).toBe("false");
    expect(sent()).toBe("notebooks");
  });

  it("va à une option par ses premières lettres", async () => {
    await render();

    await press(combobox(), "g");
    expect(combobox().getAttribute("aria-activedescendant")).toBe(
      "source-option-2",
    );
    await press(combobox(), "x");
    expect(combobox().getAttribute("aria-activedescendant")).toBe(
      "source-option-2",
    );
    const shortcut = await press(combobox(), "a", { ctrlKey: true });
    expect(shortcut.defaultPrevented).toBe(false);
  });

  it("cherche aussi par lettre dans la liste ouverte", async () => {
    await render("all");

    await press(combobox(), "ArrowDown");
    await press(combobox(), "c");
    expect(combobox().getAttribute("aria-activedescendant")).toBe(
      "source-option-1",
    );
  });

  it("enchaîne les lettres tapées vite, recommence après une pause", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await render("all");

    await press(combobox(), "c");
    await press(combobox(), "a");
    expect(combobox().getAttribute("aria-activedescendant")).toBe(
      "source-option-1",
    );
    vi.setSystemTime(Date.now() + 1000);
    await press(combobox(), "g");
    expect(combobox().getAttribute("aria-activedescendant")).toBe(
      "source-option-2",
    );
    vi.useRealTimers();
  });

  it("s'ouvre et se referme au clic, et choisit une option cliquée", async () => {
    await render();

    await click(combobox());
    expect(combobox().getAttribute("aria-expanded")).toBe("true");
    await click(combobox());
    expect(combobox().getAttribute("aria-expanded")).toBe("false");

    await click(combobox());
    await click(options()[0]);
    expect(sent()).toBe("all");
    expect(combobox().getAttribute("aria-expanded")).toBe("false");
  });

  it("se ferme quand le focus quitte le combobox", async () => {
    await render();
    await press(combobox(), "ArrowDown");

    combobox().dispatchEvent(
      new FocusEvent("focusout", {
        bubbles: true,
        relatedTarget: options()[0],
      }),
    );
    await press(combobox(), "Shift");
    expect(combobox().getAttribute("aria-expanded")).toBe("true");

    const outside = mounted.container.querySelector<HTMLElement>("#outside");
    combobox().dispatchEvent(
      new FocusEvent("focusout", { bubbles: true, relatedTarget: outside }),
    );
    await press(combobox(), "Shift");

    expect(combobox().getAttribute("aria-expanded")).toBe("false");
  });
});

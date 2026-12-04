import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { localeOf } from "../../stories/helpers";
import { t } from "../messages/format";
import { THEME_STORAGE_KEY } from "../theme/resolve";
import { ThemeSwitch } from "./theme-switch";

/** Each story starts with no saved choice, and puts the project's theme back afterwards. */
const meta = {
  title: "Foundations/ThemeSwitch",
  component: ThemeSwitch,
  beforeEach: () => {
    const theme = document.documentElement.dataset.theme;
    localStorage.removeItem(THEME_STORAGE_KEY);
    return () => {
      localStorage.removeItem(THEME_STORAGE_KEY);
      if (theme === undefined) delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = theme;
    };
  },
  // on the page ground, where the footer places it (N21, N22)
  decorators: [(Story) => <div className="max-w-column">{Story()}</div>],
} satisfies Meta<typeof ThemeSwitch>;
export default meta;
type Story = StoryObj<typeof meta>;

const word = (globals: Record<string, unknown>, choice: "device" | "light" | "dark"): string => t(localeOf(globals), `theme.${choice}`);

/** Nothing saved: "Device" is chosen and the page follows the device setting. */
export const DeviceChosen: Story = {
  play: async ({ canvas, globals }) => {
    await expect(canvas.getByRole("radiogroup", { name: t(localeOf(globals), "theme.label") })).toBeVisible();
    await expect(canvas.getByRole("radio", { name: word(globals, "device") })).toBeChecked();
  },
};

export const LightChosen: Story = {
  play: async ({ canvas, userEvent, globals }) => {
    await userEvent.click(canvas.getByRole("radio", { name: word(globals, "light") }));
    await expect(canvas.getByRole("radio", { name: word(globals, "light") })).toBeChecked();
    await expect(document.documentElement.dataset.theme).toBe("light");
    await expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  },
};

export const DarkChosen: Story = {
  play: async ({ canvas, userEvent, globals }) => {
    await userEvent.click(canvas.getByRole("radio", { name: word(globals, "dark") }));
    await expect(canvas.getByRole("radio", { name: word(globals, "dark") })).toBeChecked();
    await expect(document.documentElement.dataset.theme).toBe("dark");
    await expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
  },
};

/** Choosing "Device" after "Dark" removes the saved choice and the page's `data-theme`. */
export const BackToDevice: Story = {
  play: async ({ canvas, userEvent, globals }) => {
    await userEvent.click(canvas.getByRole("radio", { name: word(globals, "dark") }));
    await userEvent.click(canvas.getByRole("radio", { name: word(globals, "device") }));
    await expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    await expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  },
};

/** A saved choice is shown after the page loads. */
export const SavedChoiceShown: Story = {
  // the saved choice is the project's theme, so the page and the switch agree
  beforeEach: ({ globals }) => {
    localStorage.setItem(THEME_STORAGE_KEY, globals.theme === "dark" ? "dark" : "light");
  },
  play: async ({ canvas, globals }) => {
    const saved = globals.theme === "dark" ? "dark" : "light";
    await waitFor(() => expect(canvas.getByRole("radio", { name: word(globals, saved) })).toBeChecked());
  },
};

/** Keyboard: Tab reaches the chosen choice, the arrow keys choose and apply, the focus ring shows, and Tab leaves the group. */
export const Keyboard: Story = {
  play: async ({ canvas, userEvent, globals }) => {
    const device = canvas.getByRole("radio", { name: word(globals, "device") });
    await userEvent.tab();
    await expect(device).toHaveFocus();
    const chip = device.closest("label") as HTMLElement;
    await expect(chip).toHaveAttribute("data-focus-visible", "true");
    await expect(getComputedStyle(chip).outlineStyle).toBe("solid");
    await expect(getComputedStyle(chip).outlineWidth).toBe("2px");
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("radio", { name: word(globals, "light") })).toBeChecked();
    await expect(document.documentElement.dataset.theme).toBe("light");
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("radio", { name: word(globals, "dark") })).toBeChecked();
    await expect(document.documentElement.dataset.theme).toBe("dark");
    await userEvent.keyboard("{ArrowLeft}");
    await expect(canvas.getByRole("radio", { name: word(globals, "light") })).toBeChecked();
    await userEvent.tab();
    await expect(canvas.getByRole("radio", { name: word(globals, "light") })).not.toHaveFocus();
  },
};

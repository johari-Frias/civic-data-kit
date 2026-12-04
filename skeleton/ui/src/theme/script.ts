import { THEME_STORAGE_KEY } from "./resolve";

/**
 * A short script for the document head, placed before the styles are applied (kit-ui does this).
 * It reads the saved choice inside `try`, and sets `data-theme` only for "light" or "dark".
 * With nothing saved, or storage that throws, it sets nothing, so CSS follows the device setting.
 * It makes no request and sends nothing anywhere.
 */
export const THEME_SCRIPT = `(function(){try{var v=window.localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(v==="light"||v==="dark"){document.documentElement.setAttribute("data-theme",v);}}catch(e){}})();`;

import { getIframeDoc } from "./docUtil";
import {
  ConfigService,
  StyleHelper,
} from "../../assets/lib/kookit-extra-browser.min";

class styleUtil {
  // add default css for iframe
  static addDefaultCss() {
    let doc = getIframeDoc("ANY")[0];
    if (!doc) return;
    let background = document.querySelector(".viewer");
    if (!background) return;
    const backgroundStyle = `background-color:${
      ConfigService.getReaderConfig("isMergeWord") === "yes"
        ? "rgba(0,0,0,0)"
        : ConfigService.getReaderConfig("backgroundColor") ||
          "rgba(255,255,255,1)"
    };filter: brightness(${
      ConfigService.getReaderConfig("brightness") || 1
    }) invert(${
      ConfigService.getReaderConfig("isInvert") === "yes" ? 1 : 0
    });`;
    // addDefaultCss() runs on every page turn. Rewriting an unchanged
    // attribute or the whole stylesheet forces a style recalculation in both
    // the main document and the iframe, so only write when content changed.
    if (background.getAttribute("style") !== backgroundStyle) {
      background.setAttribute("style", backgroundStyle);
    }
    if (!doc.head) {
      return;
    }
    const css = this.getDefaultCss();
    //get style with id of default-style
    let styleElement = doc.getElementById("default-style");
    if (styleElement) {
      if (styleElement.textContent !== css) {
        styleElement.textContent = css;
      }
      return;
    } else {
      let style = doc.createElement("style");
      style.id = "default-style";
      style.textContent = css;
      doc.head.appendChild(style);
    }
  }
  // get default css for iframe
  static getDefaultCss() {
    return StyleHelper.getDefaultCss(ConfigService);
  }

  static applyTheme() {
    if (
      ConfigService.getReaderConfig("themeColor") &&
      ConfigService.getReaderConfig("themeColor") !== "default"
    ) {
      const style = document.createElement("link");
      style.href =
        "./assets/styles/" +
        ConfigService.getReaderConfig("themeColor") +
        ".css";
      style.rel = "stylesheet";
      document.head.appendChild(style);
    }
  }
}

export default styleUtil;

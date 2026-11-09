import React from "react";
import "./searchBox.css";
import { SearchBoxProps, SearchBoxState } from "./interface";
import { ConfigService } from "../../assets/lib/kookit-extra-browser.min";
import ConfigUtil from "../../utils/file/configUtil";
import BookUtil from "../../utils/file/bookUtil";
import DatabaseService from "../../utils/storage/databaseService";
import ReplaceUtil from "../../utils/reader/replaceUtil";
import ReplaceRule from "../../models/ReplaceRule";

class SearchBox extends React.Component<SearchBoxProps, SearchBoxState> {
  private searchToken = 0;
  private searchChunkTimer: NodeJS.Timeout | null = null;
  constructor(props: SearchBoxProps) {
    super(props);
    this.state = {
      isFocused: false,
    };
  }
  componentDidMount() {
    if (this.props.isNavSearch) {
      let searchBox: any = document.querySelector(".header-search-box");
      searchBox && searchBox.focus();
    }
  }
  componentWillUnmount() {
    this.cancelPendingSearch();
  }
  cancelPendingSearch = () => {
    this.searchToken++;
    if (this.searchChunkTimer) {
      clearTimeout(this.searchChunkTimer);
      this.searchChunkTimer = null;
    }
  };
  handleMouse = async () => {
    let value = (this.refs.searchBox as any).value;
    if (this.props.isNavSearch) {
      value && this.search(value);
    }
    this.setState({ isFocused: false });
    if (this.props.mode === "nav") {
      this.props.handleNavSearchState("searching");
    }
    let keyword = (
      document.querySelector(".header-search-box") as HTMLInputElement
    ).value.toLowerCase();
    let results = await this.handleGetSearchResults(keyword);
    if (results) {
      this.props.handleSearchResults(results);
      this.props.handleSearch(true);
      if (this.props.mode === "nav") {
        this.props.handleNavSearchState("done");
      }
    }
  };
  handleGetSearchResults = async (keyword: string) => {
    let results =
      this.props.tabMode === "note"
        ? await ConfigUtil.searchNotesByKeyword(keyword, "", "note")
        : this.props.tabMode === "highlight"
          ? await ConfigUtil.searchNotesByKeyword(keyword, "", "highlight")
          : await BookUtil.searchBooksByKeyword(keyword);
    let deletedBookKeys = ConfigService.getAllListConfig("deletedBooks");
    results = results.filter((result: any) => {
      return !deletedBookKeys.includes(
        result[
          this.props.tabMode === "note" || this.props.tabMode === "highlight"
            ? "bookKey"
            : "key"
        ]
      );
    });
    return results;
  };

  handleKey = async (event: any) => {
    if (event.keyCode !== 13) {
      return;
    }
    let value = (this.refs.searchBox as any).value;
    if (this.props.isNavSearch || this.props.isReading) {
      value && this.search(value);
    }
    this.setState({ isFocused: false });
    if (event && event.keyCode === 13) {
      let keyword = event.target.value.toLowerCase();
      let results = await this.handleGetSearchResults(keyword);
      if (results) {
        this.props.handleSearchResults(results);
        this.props.handleSearch(true);
        if (this.props.mode === "nav") {
          this.props.handleNavSearchState("done");
        }
      }
    }
  };
  search = async (q: string) => {
    const token = ++this.searchToken;
    if (this.searchChunkTimer) {
      clearTimeout(this.searchChunkTimer);
      this.searchChunkTimer = null;
    }
    this.props.handleNavSearchState("searching");
    
    // 鍔犺浇鏇挎崲瑙勫垯
    let replaceRules: any[] = [];
    try {
      const allRules: ReplaceRule[] = await DatabaseService.getAllRecords(
        "replaceRules"
      );
      const bookKey = this.props.htmlBook?.key || "";
      
      // 鍔犺浇鍏ㄥ眬瑙勫垯
      const globalRules = allRules.filter(
        (r: ReplaceRule) => r.scope === "all" && r.isEnabled
      );
      // 鍔犺浇涔︾睄涓撳睘瑙勫垯
      const bookRules = allRules.filter(
        (r: ReplaceRule) =>
          r.bookKey === bookKey && r.scope === "current" && r.isEnabled
      );
      // 鍚堝苟瑙勫垯
      const mergedRules = [...globalRules, ...bookRules];
      replaceRules = ReplaceUtil.buildParsedRules(mergedRules);
    } catch (error) {
      console.error("Failed to load replace rules for search:", error);
    }

    // 鎵ц鎼滅储
    let searchList = await this.props.htmlBook.rendition.doSearch(q);
    if (token !== this.searchToken) {
      return;
    }
    
    // 濡傛灉鏈夋浛鎹㈣鍒欙紝涔熸悳绱㈠師濮嬭瘝
    if (replaceRules.length > 0) {
      const originalTerms = ReplaceUtil.reverseSearch(q, replaceRules);
      // Equivalent to the old some() check (cfi match OR chapter+excerpt
      // match), but O(n) instead of O(n^2) for high-frequency keywords.
      const seenCfi = new Set<any>();
      const seenPosition = new Set<string>();
      for (const existing of searchList) {
        seenCfi.add(existing.cfi);
        seenPosition.add(`${existing.chapterDocIndex}|${existing.excerpt}`);
      }
      for (const originalTerm of originalTerms) {
        if (originalTerm && originalTerm !== q) {
          const additionalResults =
            await this.props.htmlBook.rendition.doSearch(originalTerm);
          if (token !== this.searchToken) {
            return;
          }
          for (const result of additionalResults) {
            const positionKey = `${result.chapterDocIndex}|${result.excerpt}`;
            if (!seenCfi.has(result.cfi) && !seenPosition.has(positionKey)) {
              seenCfi.add(result.cfi);
              seenPosition.add(positionKey);
              searchList.push(result);
            }
          }
        }
      }
    }

    this.props.handleNavSearchState("pending");

    // Parse each CFI once instead of twice per comparison (the old comparator
    // ran JSON.parse for both sides on every compare => O(n log n) parses).
    const parsedCfi = new Map<any, any>();
    const getParsedCfi = (item: any) => {
      if (parsedCfi.has(item)) {
        return parsedCfi.get(item);
      }
      let value = null;
      try {
        value = JSON.parse(item.cfi);
      } catch (e) {
        // Keep original order when CFI cannot be parsed.
      }
      parsedCfi.set(item, value);
      return value;
    };

    searchList.sort((a: any, b: any) => {
      const chapterDiff = (a.chapterDocIndex || 0) - (b.chapterDocIndex || 0);
      if (chapterDiff !== 0) {
        return chapterDiff;
      }
      const cfiA = getParsedCfi(a);
      const cfiB = getParsedCfi(b);
      if (cfiA && cfiB) {
        if (cfiA.percentage !== undefined && cfiB.percentage !== undefined) {
          return cfiA.percentage - cfiB.percentage;
        }
        if (cfiA.count !== undefined && cfiB.count !== undefined) {
          return cfiA.count - cfiB.count;
        }
      }
      return 0;
    });

    // The highlight regex is identical for every result; build it once.
    const highlightRegex = new RegExp(
      q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "gi"
    );
    const formattedSearchList = searchList.map((item: any) => {
      let excerpt = item.excerpt;
      if (replaceRules.length > 0) {
        excerpt = ReplaceUtil.applyRulesToSearchResult(excerpt, replaceRules);
      }
      item.excerpt = excerpt.replace(
        highlightRegex,
        `<span class="content-search-text">$&</span>`
      );
      return item;
    });
    this.renderSearchResultsInChunks(formattedSearchList, token);
  };

  renderSearchResultsInChunks = (searchList: any[], token: number) => {
    const chunkSize = 50;
    let endIndex = Math.min(chunkSize, searchList.length);
    const renderChunk = () => {
      if (token !== this.searchToken) {
        return;
      }
      this.props.handleSearchList(searchList.slice(0, endIndex));
      if (endIndex >= searchList.length) {
        this.props.handleNavSearchState("done");
        this.searchChunkTimer = null;
        return;
      }
      endIndex = Math.min(endIndex + chunkSize, searchList.length);
      this.searchChunkTimer = setTimeout(renderChunk, 0);
    };
    renderChunk();
  };

  handleCancel = () => {
    this.cancelPendingSearch();
    if (this.props.isNavSearch) {
      this.props.handleSearchList(null);
      this.props.handleNavSearchState("done");
    }
    this.props.handleSearch(false);
    (document.querySelector(".header-search-box") as HTMLInputElement).value =
      "";
  };

  render() {
    return (
      <div style={{ position: "relative" }}>
        <input
          type="text"
          ref="searchBox"
          className="header-search-box"
          onKeyDown={(event) => {
            this.handleKey(event);
          }}
          onFocus={() => {
            this.setState({ isFocused: true });

            if (this.props.mode === "nav") {
              this.props.handleNavSearchState("focused");
            }
          }}
          placeholder={
            this.props.isNavSearch || this.props.mode === "nav"
              ? this.props.t("Search in the Book")
              : this.props.tabMode === "note"
                ? this.props.t("Search my notes")
                : this.props.tabMode === "highlight"
                  ? this.props.t("Search my highlights")
                  : this.props.t("Search my library")
          }
          style={
            this.props.mode === "nav"
              ? {
                  width: this.props.width,
                  height: this.props.height,
                  paddingRight: "30px",
                }
              : {}
          }
          onCompositionStart={() => {
            if (this.props.mode === "nav") {
              this.props.handleNavSearchState("focused");
            }
            if (this.props.isNavLocked) {
              return;
            } else {
              ConfigService.setReaderConfig("isTempLocked", "yes");
              ConfigService.setReaderConfig("isNavLocked", "yes");
            }
          }}
          onCompositionEnd={() => {
            if (ConfigService.getReaderConfig("isTempLocked") === "yes") {
              ConfigService.setReaderConfig("isNavLocked", "");
              ConfigService.setReaderConfig("isTempLocked", "");
            }
          }}
        />
        {this.props.isSearch && !this.state.isFocused ? (
          <span
            className="header-search-text"
            onClick={() => {
              this.handleCancel();
            }}
            style={
              this.props.mode === "nav" ? { right: "-9px", top: "14px" } : {}
            }
          >
            <span className="icon-close theme-color-delete"></span>
          </span>
        ) : (
          <span
            className="header-search-text"
            onClick={() => {
              this.handleMouse();
            }}
          >
            <span
              className="icon-search header-search-icon"
              style={this.props.mode === "nav" ? { right: "5px" } : {}}
            ></span>
          </span>
        )}
      </div>
    );
  }
}

export default SearchBox;

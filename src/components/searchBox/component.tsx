import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import "./searchBox.css";
import {
  ConfigService,
  CollectionUtil,
} from "../../assets/lib/kookit-extra-browser.min";
import ConfigUtil from "../../utils/file/configUtil";
import BookUtil from "../../utils/file/bookUtil";
import { useAppStore } from "../../store/useAppStore";
import ReplaceUtil, {
  loadReplaceRulesForBook,
} from "../../utils/reader/replaceUtil";

export interface SearchBoxProps {
  isNavSearch?: boolean;
  mode?: string;
  width?: string;
  height?: string;

  handleNavSearchState?: (state: string) => void;
  handleSearchList?: (searchList: any) => void;
}

const collectionUtil = new CollectionUtil(ConfigService);

const SearchBox = (props: SearchBoxProps) => {
  const htmlBook = useAppStore((s) => s.reader.htmlBook);
  const isNavLocked = useAppStore((s) => s.reader.isNavLocked);
  const isSearch = useAppStore((s) => s.manager.isSearch);
  const isReading = useAppStore((s) => s.book.isReading);
  const tabMode = useAppStore((s) => s.sidebar.mode);
  const handleSearchResults = useAppStore((s) => s.handleSearchResults);
  const handleSearch = useAppStore((s) => s.handleSearch);
  const currentBook = useAppStore((s) => s.book.currentBook);
  const { t } = useTranslation();
  const searchBoxRef = useRef<HTMLInputElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const searchTokenRef = useRef(0);
  const searchChunkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const cancelPendingSearch = () => {
    searchTokenRef.current++;
    if (searchChunkTimerRef.current) {
      clearTimeout(searchChunkTimerRef.current);
      searchChunkTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (props.isNavSearch) {
      let searchBox: any = document.querySelector(".header-search-box");
      searchBox && searchBox.focus();
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingSearch();
    };
  }, []);

  const handleGetSearchResults = async (keyword: string) => {
    let results =
      tabMode === "note"
        ? await ConfigUtil.searchNotesByKeyword(keyword, "", "note")
        : tabMode === "highlight"
          ? await ConfigUtil.searchNotesByKeyword(keyword, "", "highlight")
          : await BookUtil.searchBooksByKeyword(keyword);
    if (tabMode !== "note" && tabMode !== "highlight") {
      let lowerKeyword = keyword.toLowerCase();
      collectionUtil.getCollectionList().forEach((collection) => {
        if (collectionUtil.isCollectionDeleted(collection.key)) return;
        if (collection.name.toLowerCase().includes(lowerKeyword)) {
          results.push({ key: collection.key, name: collection.name });
        }
      });
    }
    let deletedBookKeys = ConfigService.getAllListConfig("deletedBooks");
    results = results.filter((result: any) => {
      return !deletedBookKeys.includes(
        result[
          tabMode === "note" || tabMode === "highlight"
            ? "bookKey"
            : "key"
        ]
      );
    });
    return results;
  };

  const search = async (q: string) => {
    const token = ++searchTokenRef.current;
    if (searchChunkTimerRef.current) {
      clearTimeout(searchChunkTimerRef.current);
      searchChunkTimerRef.current = null;
    }
    props.handleNavSearchState?.("searching");
    const replaceRules = await loadReplaceRulesForBook(currentBook?.key || "");
    let searchList: any[] = (await htmlBook.rendition.doSearch(q)) || [];
    if (token !== searchTokenRef.current) return;

    // When replacement rules exist, searching a replacement term also searches
    // the original wording and dedupes identical positions in O(n).
    if (replaceRules.length > 0) {
      const originalTerms = ReplaceUtil.reverseSearch(q, replaceRules);
      const seenCfi = new Set<any>();
      const seenPosition = new Set<string>();
      for (const existing of searchList) {
        seenCfi.add(existing.cfi);
        seenPosition.add(`${existing.chapterDocIndex}|${existing.excerpt}`);
      }
      for (const originalTerm of originalTerms) {
        if (!originalTerm || originalTerm === q) continue;
        const additionalResults =
          (await htmlBook.rendition.doSearch(originalTerm)) || [];
        if (token !== searchTokenRef.current) return;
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

    props.handleNavSearchState?.("pending");

    // Parse each CFI once instead of twice per comparison.
    const parsedCfi = new Map<any, any>();
    const getParsedCfi = (item: any) => {
      if (parsedCfi.has(item)) return parsedCfi.get(item);
      let value = null;
      try {
        value = JSON.parse(item.cfi);
      } catch (error) {
        // Keep original order when CFI cannot be parsed.
      }
      parsedCfi.set(item, value);
      return value;
    };
    searchList.sort((a: any, b: any) => {
      const chapterDiff = (a.chapterDocIndex || 0) - (b.chapterDocIndex || 0);
      if (chapterDiff !== 0) return chapterDiff;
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

    const highlightRegex = new RegExp(
      q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "gi"
    );
    const formattedSearchList = searchList.map((item: any) => {
      let excerpt = item.excerpt || "";
      if (replaceRules.length > 0) {
        excerpt = ReplaceUtil.applyRulesToSearchResult(excerpt, replaceRules);
      }
      item.excerpt = excerpt.replace(
        highlightRegex,
        `<span class="content-search-text">$&</span>`
      );
      return item;
    });

    // Render in small batches so thousands of hits do not block the UI.
    const chunkSize = 80;
    let endIndex = Math.min(chunkSize, formattedSearchList.length);
    const renderChunk = () => {
      if (token !== searchTokenRef.current) return;
      props.handleSearchList?.(formattedSearchList.slice(0, endIndex));
      if (endIndex >= formattedSearchList.length) {
        props.handleNavSearchState?.("done");
        searchChunkTimerRef.current = null;
        return;
      }
      endIndex = Math.min(
        endIndex + chunkSize,
        formattedSearchList.length
      );
      searchChunkTimerRef.current = setTimeout(renderChunk, 16);
    };
    renderChunk();
  };

  const handleMouse = async () => {
    let value = searchBoxRef.current?.value || "";
    if (props.isNavSearch) {
      value && search(value);
    }
    setIsFocused(false);
    if (props.mode === "nav") {
      props.handleNavSearchState?.("searching");
    }
    let keyword = (
      document.querySelector(".header-search-box") as HTMLInputElement
    ).value.toLowerCase();
    let results = await handleGetSearchResults(keyword);
    if (results) {
      handleSearchResults(results);
      handleSearch(true);
      if (props.mode === "nav") {
        props.handleNavSearchState?.("done");
      }
    }
  };

  const handleKey = async (event: any) => {
    if (event.keyCode !== 13) {
      return;
    }
    let value = searchBoxRef.current?.value || "";
    if (props.isNavSearch || isReading) {
      value && search(value);
    }
    setIsFocused(false);
    if (event && event.keyCode === 13) {
      let keyword = event.target.value.toLowerCase();
      let results = await handleGetSearchResults(keyword);
      if (results) {
        handleSearchResults(results);
        handleSearch(true);
        if (props.mode === "nav") {
          props.handleNavSearchState?.("done");
        }
      }
    }
  };

  const handleCancel = () => {
    cancelPendingSearch();
    if (props.isNavSearch) {
      props.handleSearchList?.(null);
      props.handleNavSearchState?.("done");
    }
    handleSearch(false);
    (document.querySelector(".header-search-box") as HTMLInputElement).value =
      "";
  };

  return (
    <div style={{ position: "relative" }}>
      <input
        type="text"
        ref={searchBoxRef}
        className="header-search-box"
        onKeyDown={(event) => {
          handleKey(event);
        }}
        onFocus={() => {
          setIsFocused(true);

          if (props.mode === "nav") {
            props.handleNavSearchState?.("focused");
          }
        }}
        placeholder={
          props.isNavSearch || props.mode === "nav"
            ? t("Search in the Book")
            : tabMode === "note"
              ? t("Search my notes")
              : tabMode === "highlight"
                ? t("Search my highlights")
                : t("Search my library")
        }
        style={
          props.mode === "nav"
            ? {
                width: props.width,
                height: props.height,
                paddingRight: "30px",
              }
            : {}
        }
        onCompositionStart={() => {
          if (props.mode === "nav") {
            props.handleNavSearchState?.("focused");
          }
          if (isNavLocked) {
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
      {isSearch && !isFocused ? (
        <span
          className="header-search-text"
          onClick={() => {
            handleCancel();
          }}
          style={props.mode === "nav" ? { right: "-9px", top: "14px" } : {}}
        >
          <span className="icon-close theme-color-delete"></span>
        </span>
      ) : (
        <span
          className="header-search-text"
          onClick={() => {
            handleMouse();
          }}
        >
          <span
            className="icon-search header-search-icon"
            style={props.mode === "nav" ? { right: "5px" } : {}}
          ></span>
        </span>
      )}
    </div>
  );
};

export default SearchBox;

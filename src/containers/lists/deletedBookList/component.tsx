import { useEffect, useMemo, useRef, useState } from "react";
import "./booklist.css";
import BookCardItem from "../../../components/bookCardItem";
import BookCoverItem from "../../../components/bookCoverItem";
import BookListItem from "../../../components/bookListItem";
import CollectionItem from "../../../components/collectionItem";
import BookModel from "../../../models/Book";
import { Trans } from "react-i18next";
import ViewMode from "../../../components/viewMode";
import DatabaseService from "../../../utils/storage/databaseService";
import {
  ConfigService,
  CollectionUtil,
} from "../../../assets/lib/kookit-extra-browser.min";
import EmptyPage from "../../emptyPage";
import { useAppStore } from "../../../store/useAppStore";

export interface BookListState {
  fullBooksData: BookModel[];
  displayedBooksCount: number;
  isLoading: boolean;
}

// Mounting every deleted book at once blocked the renderer: each book item
// runs several IPC / disk checks on mount. Render the trash in pages, the same
// way the main book list does.
const PAGE_SIZE = 24;
// Stay comfortably below SQLite's bound parameter limit.
const QUERY_CHUNK_SIZE = 400;

const collectionUtil = new CollectionUtil(ConfigService);

const BookList = () => {
  const deletedBooks = useAppStore((s) => s.manager.deletedBooks);
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const viewMode = useAppStore((s) => s.manager.viewMode);
  const selectedBooks = useAppStore((s) => s.manager.selectedBooks);
  const handleDeleteDialog = useAppStore((s) => s.handleDeleteDialog);
  const [state, setState] = useState<BookListState>({
    fullBooksData: [],
    displayedBooksCount: PAGE_SIZE,
    isLoading: true,
  });
  const scrollContainer = useRef<HTMLUListElement | null>(null);
  const loadTokenRef = useRef(0);
  // handleFetchBooks() always produces a fresh deletedBooks array even when
  // the keys did not change; compare the key signature to avoid reloading the
  // whole trash on unrelated updates.
  const deletedSignature = useMemo(
    () =>
      (deletedBooks || []).map((book) => (book && book.key) || "").join("|"),
    [deletedBooks]
  );

  useEffect(() => {
    const deleted = deletedBooks || [];
    // Damaged or legacy config may contain null, empty or duplicate keys.
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const book of deleted) {
      const key = book && book.key;
      if (typeof key === "string" && key && !seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }
    const token = ++loadTokenRef.current;
    if (keys.length === 0) {
      setState({
        fullBooksData: [],
        displayedBooksCount: PAGE_SIZE,
        isLoading: false,
      });
      return;
    }
    setState((prev) => ({ ...prev, isLoading: true }));
    (async () => {
      try {
        // One batched query per 400 keys instead of N sequential getRecord()
        // IPC calls. In the web build getRecord() re-reads the whole table for
        // every key.
        const bookKeys = keys.filter(
          (key) => !collectionUtil.isCollection(key)
        );
        const records: BookModel[] = [];
        for (let i = 0; i < bookKeys.length; i += QUERY_CHUNK_SIZE) {
          const chunk = await DatabaseService.getRecordsByKeys(
            bookKeys.slice(i, i + QUERY_CHUNK_SIZE),
            "books"
          );
          if (token !== loadTokenRef.current) return;
          records.push(...((chunk || []) as BookModel[]));
        }
        const recordMap = new Map<string, BookModel>();
        for (const record of records) {
          if (record && record.key) {
            recordMap.set(record.key, record);
          }
        }
        const fullBooksData: BookModel[] = [];
        for (const key of keys) {
          if (collectionUtil.isCollection(key)) {
            const collection = collectionUtil.getCollection(key);
            if (collection) {
              fullBooksData.push(
                collectionUtil.getCollectionAsBook(collection)
              );
            }
            continue;
          }
          const record = recordMap.get(key);
          if (record) {
            fullBooksData.push(record);
          }
        }
        if (token !== loadTokenRef.current) return;
        setState({
          fullBooksData,
          displayedBooksCount: PAGE_SIZE,
          isLoading: false,
        });
        if (scrollContainer.current) {
          scrollContainer.current.scrollTop = 0;
        }
      } catch (error) {
        console.error("Failed to load deleted books:", error);
        if (token !== loadTokenRef.current) return;
        setState({
          fullBooksData: [],
          displayedBooksCount: PAGE_SIZE,
          isLoading: false,
        });
      }
    })();
    return () => {
      // Invalidate any in-flight query so it cannot setState after unmount or
      // after the trash changed again.
      loadTokenRef.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deletedSignature]);

  const loadMore = () => {
    setState((prev) => {
      if (prev.displayedBooksCount >= prev.fullBooksData.length) {
        return prev;
      }
      return {
        ...prev,
        displayedBooksCount: Math.min(
          prev.displayedBooksCount + PAGE_SIZE,
          prev.fullBooksData.length
        ),
      };
    });
  };

  // If a page is shorter than the scroll container there is no scrollbar, so
  // onScroll can never fire and the rest of the trash would stay hidden.
  useEffect(() => {
    if (state.isLoading) return;
    const container = scrollContainer.current;
    if (!container || container.clientHeight === 0) return;
    if (state.displayedBooksCount >= state.fullBooksData.length) return;
    if (container.scrollHeight <= container.clientHeight + 300) {
      loadMore();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.displayedBooksCount, state.fullBooksData, state.isLoading]);

  const handleScroll = () => {
    const container = scrollContainer.current;
    if (!container || state.isLoading) return;
    const { scrollTop, scrollHeight, clientHeight } = container;
    if (scrollTop + clientHeight >= scrollHeight - 300) {
      loadMore();
    }
  };

  const renderBookList = (books: BookModel[]) => {
    return books.map((item: BookModel) => {
      if (collectionUtil.isCollection(item.key)) {
        const collection = collectionUtil.getCollection(item.key);
        if (!collection) return null;
        return viewMode === "list" ? (
          <CollectionItem
            key={item.key}
            {...({
              collection,
              viewMode: "list",
              isSelected: selectedBooks.indexOf(item.key) > -1,
            } as any)}
          />
        ) : viewMode === "card" ? (
          <CollectionItem
            key={item.key}
            {...({
              collection,
              viewMode: "card",
              isSelected: selectedBooks.indexOf(item.key) > -1,
            } as any)}
          />
        ) : (
          <CollectionItem
            key={item.key}
            {...({
              collection,
              viewMode: "cover",
              isSelected: selectedBooks.indexOf(item.key) > -1,
            } as any)}
          />
        );
      }
      if (!item.format || item.format === "COLLECTION") {
        return null;
      }
      return viewMode === "list" ? (
        <BookListItem
          {...{
            key: item.key,
            book: item,
          }}
        />
      ) : viewMode === "card" ? (
        <BookCardItem
          {...{
            key: item.key,
            book: item,
            isSelected: selectedBooks.indexOf(item.key) > -1,
          }}
        />
      ) : (
        <BookCoverItem
          {...{
            key: item.key,
            book: item,
            isSelected: selectedBooks.indexOf(item.key) > -1,
          }}
        />
      );
    });
  };

  const hasBooks = state.fullBooksData.length > 0;
  const displayedBooks = state.fullBooksData.slice(
    0,
    state.displayedBooksCount
  );
  return (
    <>
      {hasBooks || state.isLoading ? (
        <div
          className="book-list-container-parent"
          style={
            isCollapsed
              ? { width: "calc(100vw - 70px)", left: "70px" }
              : {}
          }
        >
          <div className="book-list-container">
            <ul
              className={
                "book-list-item-box" +
                (viewMode === "cover" ? " book-list-cover-box" : "")
              }
              ref={scrollContainer}
              onScroll={handleScroll}
            >
              {renderBookList(displayedBooks)}
            </ul>
          </div>
        </div>
      ) : (
        <EmptyPage />
      )}
      {state.isLoading && (
        <div className="booklist-loading-hint">
          <Trans>Loading</Trans>
        </div>
      )}
      {hasBooks && !state.isLoading ? (
        <div
          className="book-list-header"
          style={
            isCollapsed
              ? { width: "calc(100% - 70px)", left: "70px" }
              : {}
          }
        >
          <div></div>
          <div
            className="booklist-delete-container"
            onClick={() => {
              handleDeleteDialog(true);
            }}
            style={isCollapsed ? { left: "calc(50% - 60px)" } : {}}
          >
            <Trans>Delete all books</Trans>
          </div>
          <ViewMode />
        </div>
      ) : null}
    </>
  );
};

export default BookList;

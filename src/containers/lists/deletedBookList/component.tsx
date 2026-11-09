import React from "react";
import "./booklist.css";
import BookCardItem from "../../../components/bookCardItem";
import BookCoverItem from "../../../components/bookCoverItem";
import BookListItem from "../../../components/bookListItem";
import BookModel from "../../../models/Book";
import { Trans } from "react-i18next";
import { BookListProps, BookListState } from "./interface";
import { withRouter } from "react-router-dom";
import ViewMode from "../../../components/viewMode";
import DatabaseService from "../../../utils/storage/databaseService";
import EmptyPage from "../../emptyPage";

// Mounting every deleted book at once blocked the renderer thread: each book
// item performs several synchronous IPC / disk checks in componentDidMount.
// Render the trash in pages, the same way the main book list does.
const PAGE_SIZE = 24;
// Stay comfortably below SQLite's bound parameter limit.
const QUERY_CHUNK_SIZE = 400;

class BookList extends React.Component<BookListProps, BookListState> {
  private loadToken = 0;
  private scrollContainer: React.RefObject<HTMLUListElement>;
  private deletedKeySignature = "";

  constructor(props: BookListProps) {
    super(props);
    this.scrollContainer = React.createRef();
    this.state = {
      fullBooksData: [],
      displayedBooksCount: PAGE_SIZE,
      isLoading: true,
    };
  }

  componentDidMount() {
    // componentWillReceiveProps does not run on the initial mount, so load
    // explicitly here; otherwise the trash could stay "empty" forever.
    this.loadDeletedBooks();
  }

  componentDidUpdate() {
    // handleFetchBooks() always dispatches a brand new deletedBooks array,
    // even when nothing changed. Compare the keys instead of the reference,
    // otherwise every unrelated redux action restarts a full reload.
    if (
      this.getDeletedKeySignature(this.props.deletedBooks) !==
      this.deletedKeySignature
    ) {
      this.loadDeletedBooks();
    }
  }

  componentWillUnmount() {
    // Invalidate any in-flight query so it cannot setState after unmount.
    this.loadToken++;
  }

  getDeletedKeySignature = (books: BookModel[]) => {
    return (books || []).map((book) => (book && book.key) || "").join("|");
  };

  loadDeletedBooks = async () => {
    const deletedBooks = this.props.deletedBooks || [];
    this.deletedKeySignature = this.getDeletedKeySignature(deletedBooks);
    const token = ++this.loadToken;

    // Damaged or legacy config can contain null, empty or duplicated keys.
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const book of deletedBooks) {
      const key = book && book.key;
      if (typeof key === "string" && key && !seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }

    if (keys.length === 0) {
      this.setState({
        fullBooksData: [],
        displayedBooksCount: PAGE_SIZE,
        isLoading: false,
      });
      return;
    }

    this.setState({ isLoading: true });
    try {
      // One batched query instead of N sequential getRecord() calls. In the
      // web build getRecord() re-reads the whole books table for every key.
      const records: BookModel[] = [];
      for (let i = 0; i < keys.length; i += QUERY_CHUNK_SIZE) {
        const chunk = await DatabaseService.getRecordsByKeys(
          keys.slice(i, i + QUERY_CHUNK_SIZE),
          "books"
        );
        if (token !== this.loadToken) return;
        records.push(...(chunk || []));
      }

      const recordMap = new Map<string, BookModel>();
      for (const record of records) {
        if (record && record.key) {
          recordMap.set(record.key, record);
        }
      }
      const fullBooksData = keys
        .map((key) => recordMap.get(key))
        .filter((book) => book) as BookModel[];

      this.setState(
        {
          fullBooksData,
          displayedBooksCount: PAGE_SIZE,
          isLoading: false,
        },
        () => {
          if (this.scrollContainer.current) {
            this.scrollContainer.current.scrollTop = 0;
          }
          this.fillViewportIfNeeded();
        }
      );
    } catch (error) {
      console.error("Failed to load deleted books:", error);
      if (token !== this.loadToken) return;
      this.setState({ fullBooksData: [], isLoading: false });
    }
  };

  // If the page is shorter than the scroll container there is no scrollbar,
  // so onScroll can never fire and the rest of the trash would stay hidden.
  fillViewportIfNeeded = () => {
    const container = this.scrollContainer.current;
    if (!container) return;
    if (this.state.displayedBooksCount >= this.state.fullBooksData.length) {
      return;
    }
    if (container.scrollHeight <= container.clientHeight + 300) {
      this.loadMore();
    }
  };

  handleScroll = () => {
    const container = this.scrollContainer.current;
    if (!container) return;
    const { scrollTop, scrollHeight, clientHeight } = container;
    if (scrollTop + clientHeight >= scrollHeight - 300) {
      this.loadMore();
    }
  };

  loadMore = () => {
    const { fullBooksData, displayedBooksCount } = this.state;
    if (displayedBooksCount >= fullBooksData.length) return;
    this.setState(
      {
        displayedBooksCount: Math.min(
          displayedBooksCount + PAGE_SIZE,
          fullBooksData.length
        ),
      },
      () => this.fillViewportIfNeeded()
    );
  };

  renderBookList = () => {
    const books = this.state.fullBooksData.slice(
      0,
      this.state.displayedBooksCount
    );
    const selectedBooks = this.props.selectedBooks || [];
    return books.map((item: BookModel) => {
      // Use the stable book key instead of the array index. Index keys make
      // React reuse the wrong item when the trash changes, which retriggers
      // the expensive componentWillReceiveProps of every book item.
      return this.props.viewMode === "list" ? (
        <BookListItem
          {...{
            key: item.key,
            book: item,
          }}
        />
      ) : this.props.viewMode === "card" ? (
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

  render() {
    const { fullBooksData, isLoading } = this.state;
    const hasBooks = fullBooksData.length > 0;
    return (
      <>
        {hasBooks || isLoading ? (
          <div
            className="book-list-container-parent"
            style={
              this.props.isCollapsed
                ? { width: "calc(100vw - 70px)", left: "70px" }
                : {}
            }
          >
            <div className="book-list-container">
              <ul
                className="book-list-item-box"
                ref={this.scrollContainer}
                onScroll={this.handleScroll}
              >
                {this.renderBookList()}
              </ul>
            </div>
          </div>
        ) : (
          <EmptyPage />
        )}
        {isLoading && (
          <div className="booklist-loading-hint">
            <Trans>Loading</Trans>
          </div>
        )}
        {hasBooks && !isLoading ? (
          <div
            className="book-list-header"
            style={
              this.props.isCollapsed
                ? { width: "calc(100% - 70px)", left: "70px" }
                : {}
            }
          >
            <div></div>
            <div
              className="booklist-delete-container"
              onClick={() => {
                this.props.handleDeleteDialog(true);
              }}
              style={
                this.props.isCollapsed ? { left: "calc(50% - 60px)" } : {}
              }
            >
              <Trans>Delete all books</Trans>
            </div>
            <ViewMode />
          </div>
        ) : null}
      </>
    );
  }
}

export default withRouter(BookList as any);

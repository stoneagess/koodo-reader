import { useCallback, useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import "./replaceList.css";
import { Trans, useTranslation } from "react-i18next";
import DatabaseService from "../../../utils/storage/databaseService";
import ReplaceRule from "../../../models/ReplaceRule";
import ReplaceUtil, {
  invalidateReplaceRulesCache,
} from "../../../utils/reader/replaceUtil";
import { useAppStore } from "../../../store/useAppStore";

const ReplaceList = () => {
  const currentBook = useAppStore((s) => s.book.currentBook);
  const renderBookFunc = useAppStore((s) => s.book.renderBookFunc);
  const { t } = useTranslation();
  const [scope, setScope] = useState("current");
  const [rulesText, setRulesText] = useState("");
  const [savedRulesText, setSavedRulesText] = useState("");
  const [isDirty, setIsDirty] = useState(false);

  const loadReplaceRules = useCallback(async () => {
    const bookKey = currentBook?.key || "";
    try {
      const allRules = ((await DatabaseService.getAllRecords(
        "replaceRules"
      )) || []) as ReplaceRule[];
      const bookRule = allRules.find(
        (rule) => rule.bookKey === bookKey && rule.scope === "current"
      );
      if (bookRule) {
        setScope("current");
        setRulesText(bookRule.rules || "");
        setSavedRulesText(bookRule.rules || "");
        setIsDirty(false);
        return;
      }
      const globalRule = allRules.find((rule) => rule.scope === "all");
      if (globalRule) {
        setScope("all");
        setRulesText(globalRule.rules || "");
        setSavedRulesText(globalRule.rules || "");
        setIsDirty(false);
        return;
      }
      setScope("current");
      setRulesText("");
      setSavedRulesText("");
      setIsDirty(false);
    } catch (error) {
      console.error("Failed to load replace rules:", error);
      setRulesText("");
      setSavedRulesText("");
      setIsDirty(false);
    }
  }, [currentBook?.key]);

  useEffect(() => {
    loadReplaceRules();
  }, [loadReplaceRules]);

  const handleConfirm = async () => {
    const bookKey = currentBook?.key || "";
    try {
      const validRulesCount = ReplaceUtil.validateRules(rulesText);
      const allRules = ((await DatabaseService.getAllRecords(
        "replaceRules"
      )) || []) as ReplaceRule[];
      const existingRule =
        scope === "current"
          ? allRules.find(
              (rule) => rule.bookKey === bookKey && rule.scope === "current"
            )
          : allRules.find((rule) => rule.scope === "all");
      const now = Date.now();
      if (existingRule) {
        existingRule.rules = rulesText;
        existingRule.updateTime = now;
        existingRule.isEnabled = validRulesCount > 0;
        await DatabaseService.updateRecord(existingRule, "replaceRules");
      } else {
        const newRule = new ReplaceRule(
          `rule-${now}`,
          scope === "current" ? bookKey : "",
          scope,
          rulesText,
          validRulesCount > 0,
          now,
          now
        );
        await DatabaseService.saveRecord(newRule, "replaceRules");
      }
      setSavedRulesText(rulesText);
      setIsDirty(false);
      invalidateReplaceRulesCache();
      if (renderBookFunc) {
        renderBookFunc();
      }
    } catch (error) {
      console.error("Failed to save replace rules:", error);
    }
  };

  const handleCancel = () => {
    setRulesText(savedRulesText);
    setIsDirty(false);
  };

  const handleScopeChange = (event: ChangeEvent<HTMLInputElement>) => {
    setScope(event.target.value);
    setIsDirty(true);
  };

  return (
    <div className="replace-list-container">
      <div className="replace-scope-selector">
        <div className="replace-scope-option">
          <input
            type="radio"
            id="scope-current"
            name="scope"
            value="current"
            checked={scope === "current"}
            onChange={handleScopeChange}
          />
          <label htmlFor="scope-current">
            <Trans>Current Book Only</Trans>
          </label>
        </div>
        <div className="replace-scope-option">
          <input
            type="radio"
            id="scope-all"
            name="scope"
            value="all"
            checked={scope === "all"}
            onChange={handleScopeChange}
          />
          <label htmlFor="scope-all">
            <Trans>All Books</Trans>
          </label>
        </div>
      </div>

      <div className="replace-rules-section">
        <label className="replace-rules-label">
          <Trans>Replacement Rules</Trans>
        </label>
        <span className="replace-rules-hint">
          <Trans>Rules Hint</Trans>
        </span>
        <textarea
          className="replace-rules-textarea"
          value={rulesText}
          onChange={(event) => {
            const value = event.target.value;
            setRulesText(value);
            setIsDirty(value !== savedRulesText);
          }}
          placeholder={t("Rules Placeholder")}
        />
      </div>

      <div className="replace-save-status">
        <span
          className={`replace-status-indicator ${isDirty ? "unsaved" : "saved"}`}
        ></span>
        <span className="replace-status-text">
          {isDirty ? (
            <Trans>Unsaved Changes</Trans>
          ) : (
            <Trans>All Changes Saved</Trans>
          )}
        </span>
      </div>

      <div className="replace-button-group">
        <button
          className="replace-btn replace-btn-cancel"
          onClick={handleCancel}
          disabled={!isDirty}
        >
          <Trans>Cancel</Trans>
        </button>
        <button
          className="replace-btn replace-btn-confirm"
          onClick={handleConfirm}
        >
          <Trans>Confirm</Trans>
        </button>
      </div>
    </div>
  );
};

export default ReplaceList;

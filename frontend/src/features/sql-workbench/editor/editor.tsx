"use client";

import {
  acceptCompletion,
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  closeCompletion,
  completionKeymap,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import type { SQLNamespace } from "@codemirror/lang-sql";
import { PostgreSQL } from "@codemirror/lang-sql";
import {
  bracketMatching,
  indentOnInput,
  LanguageSupport,
} from "@codemirror/language";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState } from "@codemirror/state";
import {
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder as placeholderExtension,
  rectangularSelection,
} from "@codemirror/view";
import type { Ref } from "react";
import { useEffect, useImperativeHandle, useRef } from "react";
import { DEFAULT_SCHEMA } from "@/features/sql-workbench/catalog/relation";
import { completionIconOption } from "@/features/sql-workbench/editor/completion/icons";
import type { CompletionCatalog } from "@/features/sql-workbench/editor/completion/sources";
import {
  catalogSource,
  contextualSource,
  EMPTY_SCOPE,
} from "@/features/sql-workbench/editor/completion/sources";
import type { CompletionScope } from "@/features/sql-workbench/editor/completion/use-namespace";
import type { SqlEditorHandle } from "@/features/sql-workbench/editor/handle";
import { padInsertion } from "@/features/sql-workbench/editor/insertion";
import { sqlEditorTheme } from "@/features/sql-workbench/editor/theme";
import {
  refreshSqlLint,
  sqlLinter,
} from "@/features/sql-workbench/editor/validation/linter";
import type { SqlValidator } from "@/features/sql-workbench/editor/validation/use-validator";
import { useMountResource } from "@/hooks/use-mount-resource";

interface SqlEditorProps {
  ariaLabel: string;
  /** Columns and relations the contextual completion ranks from. */
  completionScope?: CompletionScope | undefined;
  /**
   * Schema unqualified names resolve against (the tab's search_path).
   * Defaults to `public`.
   */
  defaultSchema?: string | undefined;
  onChange: (text: string) => void;
  onFormat: () => void;
  onRunAll: () => void;
  onRunCurrent: () => void;
  placeholder?: string | undefined;
  ref?: Ref<SqlEditorHandle> | undefined;
  schema: SQLNamespace;
  /** Server-side statement check; omit to lint nothing. */
  validate?: SqlValidator | undefined;
  value: string;
}

interface EditorCallbacks {
  onChange: (text: string) => void;
  onFormat: () => void;
  onRunAll: () => void;
  onRunCurrent: () => void;
}

const createCompartments = () => ({
  attributes: new Compartment(),
  placeholder: new Compartment(),
});

const contentAttributes = (ariaLabel: string) =>
  EditorView.contentAttributes.of({
    "aria-label": ariaLabel,
    "aria-multiline": "true",
    tabindex: "0",
    role: "textbox",
  });

const sqlLanguage = (catalogRef: { readonly current: CompletionCatalog }) => {
  const { language } = PostgreSQL;

  return new LanguageSupport(language, [
    language.data.of({ autocomplete: catalogSource(catalogRef) }),
    language.data.of({ autocomplete: contextualSource(catalogRef) }),
  ]);
};

const SqlEditor = ({
  ariaLabel,
  completionScope,
  defaultSchema = DEFAULT_SCHEMA,
  onChange,
  onFormat,
  onRunAll,
  onRunCurrent,
  placeholder,
  ref,
  schema,
  validate,
  value,
}: SqlEditorProps) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);

  const callbacksRef = useRef<EditorCallbacks>({
    onChange,
    onFormat,
    onRunAll,
    onRunCurrent,
  });

  const validateRef = useRef(validate);

  const catalogRef = useRef<CompletionCatalog>({
    defaultSchema,
    namespace: schema,
    scope: completionScope ?? EMPTY_SCOPE,
  });

  const compartments = useMountResource(createCompartments);
  const initialPropsRef = useRef({ ariaLabel, placeholder, value });

  const keepCallbacksCurrent = function keepCallbacksCurrent() {
    callbacksRef.current = { onChange, onFormat, onRunAll, onRunCurrent };

    validateRef.current = validate;

    catalogRef.current = {
      defaultSchema,
      namespace: schema,
      scope: completionScope ?? EMPTY_SCOPE,
    };
  };

  useEffect(keepCallbacksCurrent);

  useImperativeHandle(ref, () => ({
    getRunTarget: () => {
      const view = viewRef.current;

      if (!view) {
        return { cursor: 0, selection: { from: 0, to: 0 }, text: "" };
      }

      const { from, to, head } = view.state.selection.main;

      return {
        cursor: head,
        selection: { from, to },
        text: view.state.doc.toString(),
      };
    },
    insertText: (text) => {
      const view = viewRef.current;

      if (!view) {
        return;
      }

      const { from, to } = view.state.selection.main;

      const insert = padInsertion(
        view.state.doc.sliceString(Math.max(0, from - 1), from),
        text,
        view.state.doc.sliceString(to, to + 1)
      );

      view.dispatch({
        changes: { from, insert, to },
        scrollIntoView: true,
        selection: { anchor: from + insert.trimEnd().length },
      });

      view.focus();
    },
    replaceText: (text) => {
      const view = viewRef.current;

      if (!view || view.state.doc.toString() === text) {
        return;
      }

      view.dispatch({
        changes: { from: 0, insert: text, to: view.state.doc.length },
        selection: {
          anchor: Math.min(text.length, view.state.selection.main.head),
        },
      });
    },
  }));

  const mountEditor = function mountEditor() {
    const host = hostRef.current;

    if (host) {
      const runKeymap = keymap.of([
        {
          key: "Mod-Enter",
          preventDefault: true,
          run: (editorView) => {
            closeCompletion(editorView);

            callbacksRef.current.onRunCurrent();

            return true;
          },
        },
        {
          key: "Shift-Mod-Enter",
          preventDefault: true,
          run: (editorView) => {
            closeCompletion(editorView);

            callbacksRef.current.onRunAll();

            return true;
          },
        },
        {
          key: "Shift-Mod-f",
          preventDefault: true,
          run: () => {
            callbacksRef.current.onFormat();

            return true;
          },
        },
      ]);

      const initial = initialPropsRef.current;

      const state = EditorState.create({
        doc: initial.value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          history(),
          drawSelection(),
          dropCursor(),
          rectangularSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          autocompletion({
            activateOnTyping: true,
            addToOptions: [completionIconOption],
            icons: false,
            maxRenderedOptions: 40,
          }),
          highlightSelectionMatches(),
          sqlLinter(() => validateRef.current),
          EditorState.allowMultipleSelections.of(true),
          runKeymap,
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...completionKeymap,
            { key: "Tab", run: acceptCompletion },
            indentWithTab,
          ]),
          sqlLanguage(catalogRef),
          compartments.placeholder.of(
            placeholderExtension(initial.placeholder ?? "")
          ),
          compartments.attributes.of(contentAttributes(initial.ariaLabel)),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              callbacksRef.current.onChange(update.state.doc.toString());
            }
          }),
          sqlEditorTheme,
        ],
      });

      viewRef.current = new EditorView({ parent: host, state });
    }

    return () => {
      viewRef.current?.destroy();

      viewRef.current = null;
    };
  };

  useEffect(mountEditor, [compartments]);

  const syncAriaLabel = function syncAriaLabel() {
    viewRef.current?.dispatch({
      effects: compartments.attributes.reconfigure(
        contentAttributes(ariaLabel)
      ),
    });
  };

  useEffect(syncAriaLabel, [ariaLabel, compartments]);

  const syncPlaceholder = function syncPlaceholder() {
    viewRef.current?.dispatch({
      effects: compartments.placeholder.reconfigure(
        placeholderExtension(placeholder ?? "")
      ),
    });
  };

  useEffect(syncPlaceholder, [placeholder, compartments]);

  const lintScope = validate?.scopeKey;

  const relintOnScopeChange = function relintOnScopeChange() {
    if (lintScope === undefined) {
      return;
    }

    viewRef.current?.dispatch({ effects: refreshSqlLint.of(null) });
  };

  useEffect(relintOnScopeChange, [lintScope]);

  const syncExternalValue = function syncExternalValue() {
    const view = viewRef.current;

    if (!view || view.state.doc.toString() === value) {
      return;
    }

    view.dispatch({
      changes: { from: 0, insert: value, to: view.state.doc.length },
    });
  };

  useEffect(syncExternalValue, [value]);

  return (
    <div
      className="flex min-h-0 flex-1 flex-col [&_.cm-editor]:h-full"
      data-keyboard-shortcut-scope="editor"
      data-testid="sql-editor"
      ref={hostRef}
    />
  );
};

export { SqlEditor };

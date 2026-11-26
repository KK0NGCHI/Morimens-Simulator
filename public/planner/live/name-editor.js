(() => {
  "use strict";

  const live = window.MorimensLive;
  if (!live) return;
  live.ready.then(mount).catch(error => console.error("Name editor initialization failed", error));

  function mount() {
    const launcherArea = document.querySelector("[data-name-management]");
    if (!launcherArea) return;

    const kinds = {
      character: "각성체", wheel: "명륜", key: "은열쇠", covenant: "비밀계약",
      skill: "스킬", talent: "특성", enlighten: "계령",
    };
    const catalog = [...live.catalog].sort((a, b) =>
      a.english.localeCompare(b.english) || a.key.localeCompare(b.key));
    const records = new Map(catalog.map(entry => [entry.key, entry]));
    const maxNameLength = 120;
    const maxNameCodeUnits = maxNameLength * 2;
    const encoder = new TextEncoder();
    // JSON may escape each UTF-16 code unit as six bytes. Include separators and indentation.
    const maxBackupBytes = Math.max(2 * 1024 * 1024, 128 + [...records.keys()]
      .reduce((bytes, key) => bytes + encoder.encode(JSON.stringify(key)).length + maxNameCodeUnits * 6 + 16, 0));
    const drafts = new Map();
    const pageSize = 40;
    let selected = null;
    let page = 0;
    let canEdit = false;
    let busy = false;
    let sessionRequest = 0;

    function element(tag, className, label) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (label) node.textContent = label;
      return node;
    }

    function button(label, className = "simple") {
      const node = element("button", className, label);
      node.type = "button";
      return node;
    }

    function field(label, control) {
      const node = element("label", "field", label);
      node.append(control);
      return node;
    }

    const launch = button("한글 이름 관리");
    launch.id = "nameEditorOpen";
    launch.setAttribute("aria-haspopup", "dialog");

    const dialog = element("section", "name-editor name-management-panel");
    dialog.open = true;
    dialog.id = "nameEditorDialog";
    dialog.setAttribute("aria-labelledby", "nameEditorTitle");
    const header = element("header", "detail-toolbar");
    const title = element("h2", "", "한글 이름 관리");
    title.id = "nameEditorTitle";
    const close = button("닫기");
    close.hidden = true;
    header.append(title, close);

    const body = element("div", "name-editor-body");
    const session = element("div", "name-editor-session");
    const sessionText = element("span");
    const signIn = element("a", "", "ChatGPT로 로그인");
    signIn.href = "/signin-with-chatgpt?return_to=/planner/index.html";
    signIn.target = "_top";
    const signOut = element("a", "", "로그아웃");
    signOut.target = "_top";
    session.append(sessionText, signIn, signOut);

    const filters = element("div", "name-editor-filters");
    const search = element("input");
    search.type = "search";
    search.placeholder = "이름 또는 소속 검색";
    search.autofocus = true;
    const kind = element("select");
    for (const [value, label] of [["", "전체"], ...Object.entries(kinds)]) {
      const option = element("option", "", label);
      option.value = value;
      kind.append(option);
    }
    const englishOnly = element("input");
    englishOnly.type = "checkbox";
    const englishLabel = element("label", "check-label");
    englishLabel.append(englishOnly, document.createTextNode("한글명 없는 항목"));
    filters.append(field("검색", search), field("종류", kind), englishLabel);

    const grid = element("div", "name-editor-grid");
    const results = element("section", "name-editor-results");
    results.setAttribute("aria-label", "이름 검색 결과");
    const list = element("div", "name-editor-list");
    const pages = element("div", "name-editor-pages");
    const previous = button("이전");
    const next = button("다음");
    const count = element("span");
    count.setAttribute("aria-live", "polite");
    pages.append(previous, count, next);
    results.append(list, pages);

    const details = element("section", "name-editor-details");
    details.setAttribute("aria-label", "선택 항목");
    const empty = element("p", "", "편집할 항목을 선택하십시오.");
    const form = element("form");
    const metadata = element("p", "name-editor-meta");
    const english = element("p", "name-editor-value");
    const current = element("p", "name-editor-value");
    const input = element("input");
    input.type = "text";
    input.maxLength = maxNameCodeUnits;
    input.autocomplete = "off";
    const save = button("공개 저장", "simple gold");
    save.type = "submit";
    const reset = button("기본 이름으로");
    const rebase = button("최신 이름 확인했고 계속 편집");
    const conflict = element("div", "name-editor-conflict");
    conflict.append(element("p", "", "다른 곳에서 이 이름을 변경했다. 현재 이름을 확인한 뒤 편집을 계속할 수 있다."), rebase);
    const writes = element("div", "name-editor-actions");
    writes.append(save, reset);
    form.append(metadata, element("div", "name-editor-label", "영어 이름"), english,
      element("div", "name-editor-label", "현재 공개 이름"), current, field("한글 이름", input),
      conflict, writes);
    details.append(empty, form);
    grid.append(results, details);

    const backup = element("div", "name-editor-actions");
    const exportButton = button("이름 JSON 내보내기");
    const importButton = button("이름 JSON 복원");
    const fileInput = element("input");
    fileInput.type = "file";
    fileInput.accept = ".json,application/json";
    fileInput.hidden = true;
    backup.append(exportButton, importButton, fileInput);
    const status = element("p", "name-editor-status");
    status.setAttribute("role", "status");
    body.append(session, filters, grid, backup, status);
    dialog.append(header, body);
    launcherArea.append(dialog);

    function override(key) {
      return live.names?.overrides?.[key] ?? { name: null, version: 0 };
    }

    function name(entry) {
      return live.getName(entry.key) || entry.english;
    }

    function editableName(entry) {
      return override(entry.key).name ?? entry.existingKorean ?? "";
    }

    function announce(message, error = false) {
      status.textContent = message;
      status.classList.toggle("name-editor-error", error);
    }

    function renderList() {
      const query = search.value.trim().normalize().toLocaleLowerCase();
      const matched = catalog.filter(entry => {
        if (kind.value && entry.kind !== kind.value) return false;
        const publicName = name(entry);
        if (englishOnly.checked && (override(entry.key).name !== null || entry.existingKorean
          || /\p{Script=Hangul}/u.test(publicName))) return false;
        return [entry.english, publicName, entry.ownerEnglish]
          .some(value => value?.normalize().toLocaleLowerCase().includes(query));
      });
      page = Math.min(page, Math.max(0, Math.ceil(matched.length / pageSize) - 1));
      const start = page * pageSize;
      const focusedKey = document.activeElement?.dataset.nameKey;
      const rows = document.createDocumentFragment();
      let focusedRow;
      for (const entry of matched.slice(start, start + pageSize)) {
        const row = button("", "name-editor-row");
        row.dataset.nameKey = entry.key;
        row.setAttribute("aria-pressed", String(selected === entry));
        const context = [kinds[entry.kind] || entry.kind, entry.ownerEnglish].filter(Boolean).join(" · ");
        const publicName = name(entry);
        row.append(element("strong", "", publicName), element("small", "", context),
          ...(entry.english === publicName ? [] : [element("small", "", entry.english)]));
        row.addEventListener("click", () => {
          selected = entry;
          [...list.children].forEach(child =>
            child.setAttribute("aria-pressed", String(child === row)));
          renderDetails();
          if (!input.readOnly) input.focus();
        });
        if (focusedKey === entry.key) focusedRow = row;
        rows.append(row);
      }
      if (!matched.length) rows.append(element("p", "name-editor-no-results", "검색 결과가 없다."));
      list.replaceChildren(rows);
      focusedRow?.focus({ preventScroll: true });
      count.textContent = matched.length ? `${start + 1}–${Math.min(start + pageSize, matched.length)} / ${matched.length}` : "0개";
      previous.disabled = page === 0;
      next.disabled = start + pageSize >= matched.length;
    }

    function renderDetails() {
      empty.hidden = Boolean(selected);
      form.hidden = !selected;
      backup.hidden = !canEdit;
      signIn.hidden = canEdit;
      signOut.hidden = !canEdit || !signOut.getAttribute("href");
      exportButton.disabled = importButton.disabled = busy || !live.online;
      if (!selected) return;

      const row = override(selected.key);
      const draft = drafts.get(selected.key);
      const stale = draft && draft.version !== row.version;
      metadata.textContent = [kinds[selected.kind] || selected.kind, selected.ownerEnglish].filter(Boolean).join(" · ");
      english.textContent = selected.english;
      current.textContent = name(selected);
      const value = draft?.value ?? editableName(selected);
      if (input.value !== value) input.value = value;
      input.placeholder = "한글 이름 입력";
      conflict.hidden = !stale || !canEdit;
      rebase.disabled = busy || !live.online;
      writes.hidden = !canEdit;
      input.readOnly = !canEdit || busy;
      save.disabled = !canEdit || busy || !live.online || !draft || stale || !value.trim();
      reset.disabled = !canEdit || busy || !live.online || stale || row.name === null;
    }

    function resetPage() {
      page = 0;
      list.scrollTop = 0;
      renderList();
    }

    async function refreshSession() {
      const request = ++sessionRequest;
      canEdit = false;
      signOut.removeAttribute("href");
      sessionText.textContent = "관리 권한 확인 중";
      renderDetails();
      try {
        const response = await fetch("/api/admin/session", { cache: "no-store", signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error("Session unavailable");
        const sessionData = await response.json();
        if (request !== sessionRequest) return;
        canEdit = sessionData.canEdit === true;
        if (canEdit && typeof sessionData.signOutUrl === "string") {
          const url = new URL(sessionData.signOutUrl, location.origin);
          if (url.origin === location.origin && /^https?:$/.test(url.protocol)) signOut.href = url.href;
        }
        sessionText.textContent = canEdit ? "관리자 · 저장하면 모든 방문자에게 공개된다." : "읽기 전용 · 관리자 계정으로 로그인하면 편집할 수 있다.";
      } catch {
        if (request !== sessionRequest) return;
        sessionText.textContent = "관리 권한을 확인하지 못했다. 창을 다시 열어 확인하십시오.";
      }
      renderDetails();
    }

    async function write(key, value, expectedVersion) {
      const response = await fetch("/api/admin/names", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, name: value, expectedVersion }),
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        const error = new Error("Name write rejected");
        error.status = response.status;
        throw error;
      }
      const snapshot = await response.json();
      const row = snapshot?.overrides?.[key];
      if (!Number.isSafeInteger(snapshot?.revision) || !Number.isSafeInteger(row?.version)
          || row.version < expectedVersion + 1 || !(row.name === null || typeof row.name === "string")) {
        throw new Error("Unexpected name write response");
      }
      live.applyNames(snapshot);
      return override(key).name === value && row.name === value;
    }

    function errorMessage(error) {
      if (error.status === 409) return "다른 곳에서 이름을 변경했다. 최신 이름을 확인하십시오.";
      if (error.status === 401 || error.status === 403) return "관리자 권한을 다시 확인하십시오.";
      if (error.status === 400) return "이름 또는 항목이 저장 조건에 맞지 않다.";
      return "서버 응답을 확인하지 못했다. 현재 공개 이름을 확인하십시오.";
    }

    function validName(value) {
      return value === null || (typeof value === "string" && value === value.trim()
        && value.length > 0 && [...value].length <= maxNameLength && !/[\u0000-\u001f\u007f-\u009f]/u.test(value));
    }

    async function saveSelected(resetName) {
      if (resetName ? reset.disabled : save.disabled) return;
      const { key } = selected;
      const draft = drafts.get(key);
      const expectedVersion = draft?.version ?? override(key).version;
      const value = resetName ? null : draft.value.trim();
      if (!validName(value)) {
        announce("이름은 제어 문자를 제외한 1~120자로 입력하십시오.", true);
        return;
      }
      busy = true;
      renderDetails();
      announce("저장 중");
      try {
        if (await write(key, value, expectedVersion)) {
          drafts.delete(key);
          announce(resetName ? "기본 이름을 공개했다." : "한글 이름을 공개 저장했다.");
        } else {
          announce("저장 직후 이름이 다시 변경되었다. 현재 공개 이름을 확인하십시오.", true);
        }
      } catch (error) {
        announce(errorMessage(error), true);
        await live.refreshNames().catch(() => {});
        if (error.status === 401 || error.status === 403) await refreshSession();
      } finally {
        busy = false;
        renderDetails();
      }
    }

    function exportNames() {
      if (!canEdit || busy || !live.online) return;
      const overrides = Object.fromEntries(Object.entries(live.names.overrides)
        .filter(([key]) => records.has(key))
        .map(([key, row]) => [key, row.name]));
      const backupFile = { schemaVersion: 1, overrides };
      const url = URL.createObjectURL(new Blob([JSON.stringify(backupFile, null, 2)], { type: "application/json" }));
      const download = element("a");
      download.href = url;
      download.download = "morimens-korean-names.json";
      document.body.append(download);
      download.click();
      download.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function restore(file) {
      if (!file || busy || !canEdit || !live.online) return;
      if (file.size > maxBackupBytes) {
        announce("이름 JSON 파일이 크기 제한을 초과했다.", true);
        return;
      }
      busy = true;
      renderDetails();
      let items;
      try {
        const data = JSON.parse(await file.text());
        if (data?.schemaVersion !== 1 || !data.overrides || typeof data.overrides !== "object"
            || Array.isArray(data.overrides)) throw new Error("Invalid backup");
        items = Object.entries(data.overrides);
        if (items.length > records.size || items.some(([key, value]) => !records.has(key) || !validName(value))) {
          throw new Error("Invalid backup entries");
        }
      } catch {
        announce("이름 JSON 형식이 올바르지 않다. 현재 목록에 있는 항목만 복원할 수 있다.", true);
        busy = false;
        renderDetails();
        return;
      }

      let saved = 0;
      let skipped = 0;
      try {
        await live.refreshNames();
        const changes = items.map(([key, value]) => ({ key, value, original: override(key) }));
        for (const { key, value, original } of changes) {
          if (original.name === value) {
            skipped += 1;
            continue;
          }
          announce(`이름 복원 중 · ${saved + skipped}/${items.length}개 확인`);
          if (!await write(key, value, original.version)) {
            const error = new Error("Name changed after restore write");
            error.status = 409;
            throw error;
          }
          saved += 1;
        }
        announce(`복원 완료 · ${saved}개 공개 저장, ${skipped}개 동일`);
      } catch (error) {
        const remaining = items.length - saved - skipped;
        announce(`복원 중단 · ${saved}개 공개 저장 확인, ${skipped}개 동일, ${remaining}개 미확인 또는 미처리. ${errorMessage(error)}`, true);
        await live.refreshNames().catch(() => {});
        if (error.status === 401 || error.status === 403) await refreshSession();
      } finally {
        busy = false;
        renderDetails();
      }
    }

    function openEditor() {
      renderList();
      if (busy) return;
      announce("");
      void refreshSession();
      live.refreshNames().catch(() => {
        if (!live.online && dialog.open && !busy) announce("공개 이름 서버에 연결할 수 없다.", true);
      }).finally(renderDetails);
    }
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => launch.focus());
    search.addEventListener("input", resetPage);
    kind.addEventListener("change", resetPage);
    englishOnly.addEventListener("change", resetPage);
    previous.addEventListener("click", () => {
      page -= 1;
      list.scrollTop = 0;
      renderList();
      if (previous.disabled) list.firstElementChild?.focus();
    });
    next.addEventListener("click", () => {
      page += 1;
      list.scrollTop = 0;
      renderList();
      if (next.disabled) list.firstElementChild?.focus();
    });
    input.addEventListener("input", () => {
      const { key } = selected;
      const prior = drafts.get(key);
      if (input.value === editableName(selected)) drafts.delete(key);
      else drafts.set(key, { value: input.value, version: prior?.version ?? override(key).version });
      renderDetails();
    });
    rebase.addEventListener("click", () => {
      const { key } = selected;
      drafts.get(key).version = override(key).version;
      renderDetails();
      input.focus();
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      void saveSelected(false);
    });
    reset.addEventListener("click", () => void saveSelected(true));
    exportButton.addEventListener("click", exportNames);
    importButton.addEventListener("click", () => {
      if (canEdit && !busy && live.online) fileInput.click();
    });
    fileInput.addEventListener("change", () => {
      const file = fileInput.files[0];
      fileInput.value = "";
      void restore(file);
    });
    window.addEventListener("morimens:names-changed", () => {
      if (!dialog.open) return;
      renderList();
      renderDetails();
    });
    openEditor();
  }
})();

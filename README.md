# herdr-mod

給 [Herdr App](https://herdr.dev) 桌面版用的兩個 mod：直接在 Herdr 裡審閱 agent 寫的 Markdown，以及複製終端機連結背後的真正網址。本機和 SSH 遠端的檔案都能用。

> **English:** Two mods for the Herdr desktop app. **md-viewer** opens a `.md` path from the terminal, lets you annotate passages, sends the notes to a coding agent, and compares before and after. **copy-link** shows the real URL behind a terminal link so you can copy it. Local and SSH files both work. The md-viewer interface is in Traditional Chinese.

![在文件上加備註，右側列出所有備註](md-viewer/preview.png)

## 功能

### md-viewer：審閱 Markdown，把修改意見送給 agent

在終端機 Ctrl+點 `.md` 路徑（macOS 為 Cmd+點），文件就會用分頁打開。也可以從指令面板執行「Open Markdown file」，列出目前資料夾裡的 Markdown 檔。

**1. 選取文字，寫下備註。** 原文會自動帶進備註框，可以直接改寫，或在後面補上要求。

![選取文字後，在下方備註框改寫](images/md-viewer-compose.png)

**2. 一次送給 agent。** 選擇要送給哪個 agent，可以加上適用於全部修改的補充說明，送出前能先看到完整訊息。

![選擇 agent、填寫補充說明並預覽訊息](images/md-viewer-send.png)

**3. 對照修改前後。** agent 改完後，按「對照修改」，左右比較送出時和目前的內容。

![左右對照修改前後，標示有變更的文字](images/md-viewer-compare.png)

同一個檔案在同一個 space 只開一個分頁，再點一次會跳回原本的分頁。檔案有變動時會自動重新載入，`A−`、`A+` 可以調整字級。

### copy-link：看到並複製真正的網址

有些終端機連結只顯示文字，看不到網址。Ctrl+點連結（macOS 為 Cmd+點），就會顯示完整 URL，可以複製（Enter）或用瀏覽器開啟。

![顯示連結的完整網址，可複製或開啟](copy-link/preview.png)

## 安裝

最簡單的方式是請 Herdr 裡的 agent 幫你裝：

> 讀 ~/.config/herdr-app/AGENTS.md，然後加入 https://github.com/loverhoney2003/herdr-mod 的 md-viewer 和 copy-link

或自己動手。需要 Herdr App 0.1.21 或更新版本，先安裝並開啟過一次。mod 裝在開著 Herdr App 的那台電腦，SSH 遠端主機不用裝。

```sh
git clone https://github.com/loverhoney2003/herdr-mod.git
cd herdr-mod
```

Windows：

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

macOS / Linux：

```sh
sh install.sh
```

### 第一次安裝：建立自己的版面

Herdr 的內建版面不能加入點連結的功能，要先複製一份。已經在用自己的版面可以跳過。在指令面板執行「Duplicate layout」，或在 Herdr 開著時執行：

```sh
herdr-app do layout.clone '{"name":"main","as":"my-layout"}'
```

Herdr 會自動把 mod 加進你的版面。如果點連結沒反應，在 `~/.config/herdr-app/layouts/<版面名稱>.json` 最外層加上：

```json
"link_handlers": ["copy-link", "md-viewer"]
```

### 只裝其中一個

把 `copy-link/mods/copy-link` 或 `md-viewer/mods/md-viewer` 複製到 `~/.config/herdr-app/mods/` 即可，兩個 mod 互不相依。

## 更新

```sh
git pull
```

然後重新執行上面的安裝指令。原有的 mod 會先備份到 `~/.config/herdr-app/mods-backup/`。

## 移除

刪除 `~/.config/herdr-app/mods/` 裡的 `copy-link` 和 `md-viewer`，並從版面的 `link_handlers` 移除這兩個名稱。

## 使用前請知道

- **測試環境**：在 Windows 11 上開發和測試，也測過以 SSH 連線的 Linux 主機。macOS 和 Linux 桌面版還沒有實測，歡迎回報問題。
- **會執行的程式**：md-viewer 用 `herdr-app` 開分頁、用 `git` 找專案根目錄、用 Herdr 的 `hc` 把訊息送給 agent，列出檔案時會用 `sh` 或 PowerShell。
- **資料存在哪裡**：備註和修改前的版本只存在你電腦的 `~/.config/herdr-app/`。mod 本身不會把資料傳到其他服務，只有按下「確認送出」時，才會把訊息交給你選的 agent。
- **不會直接改你的文件**：md-viewer 只讀取檔案，修改由 agent 進行。

## 授權

[MIT](LICENSE)

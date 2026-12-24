# herdr-mod

給 [Herdr App](https://herdr.dev) 用的兩個 mod：

- **copy-link**：在終端機 Ctrl+點網址（macOS 為 Cmd+點），顯示完整 URL，可複製或開啟。
- **md-viewer**：在終端機 Ctrl+點 `.md` 路徑，用分頁顯示排版後的文件；可選取文字加備註，連同整體的補充說明一起送給 agent 修改，再對照修改前後。也可以從指令面板執行「Open Markdown file」。

mod 裝在開著 Herdr App 的那台電腦，SSH 遠端主機不用裝。

## 安裝

先安裝 Herdr App 並開啟一次（在 0.1.21 製作），再執行：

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

內建版面不能直接加入點連結的功能，要先複製一份。已經有自己的版面可以跳過。在 Herdr 的指令面板執行「Duplicate layout」，或在 Herdr 開著時執行：

```sh
herdr-app do layout.clone '{"name":"main","as":"my-layout"}'
```

Herdr 通常會自動把 mod 加進版面。如果點連結沒反應，在 `~/.config/herdr-app/layouts/<版面名稱>.json` 最外層加上：

```json
"link_handlers": ["copy-link", "md-viewer"]
```

## 更新

```sh
git pull
```

然後重新執行上面的安裝指令。原有的 mod 會先備份到 `~/.config/herdr-app/mods-backup/`。

## 注意

- md-viewer 會執行 `git`、`hc`，列出檔案時會用 `sh` 或 PowerShell。
- 備註和修改前的版本只存在各台電腦的 Herdr 裡，不會同步。

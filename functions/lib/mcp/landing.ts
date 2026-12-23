import { MCP_SERVER_DESCRIPTION, MCP_SERVER_TITLE } from './server-card';

const endpointUrl = 'https://osada.us/mcp';
const serverCardUrl = 'https://osada.us/mcp/server-card';
const installLinks = {
  cursor: 'https://cursor.com/install-mcp?name=o-sumo&config=eyJ1cmwiOiJodHRwczovL29zYWRhLnVzL21jcCJ9',
  vscode: 'https://vscode.dev/redirect?url=vscode%3Amcp/install%3F%257B%2522name%2522%253A%2522o-sumo%2522%252C%2522type%2522%253A%2522http%2522%252C%2522url%2522%253A%2522https%253A//osada.us/mcp%2522%257D',
  claude: 'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=o-sumo&connectorUrl=https%3A//osada.us/mcp',
} as const;
const claudeCodeCommand = 'claude mcp add --transport http o-sumo https://osada.us/mcp';
const landingPaths = { ja: '/mcp', en: '/mcp/en' } as const;
export type McpLandingLanguage = keyof typeof landingPaths;

// Both pages share a layout and the same client connection URL.
const landingCopy = {
  ja: {
    title: 'o-sumo MCP サーバー | 大相撲アーカイブ',
    metaDescription: 'o-sumo の公開 MCP サーバー。大相撲の番付、日別取組結果、力士名鑑を AI アシスタント（Claude、ChatGPT、Grok Build、Muse等）から取得できます。認証不要・読み取り専用。',
    socialDescription: '大相撲の公式番付・取組結果・力士プロフィールをAIエージェントに提供する公開 MCP サーバー。',
    navLabel: '案内ページ',
    languageLabel: '表示言語',
    homeBack: '← o-sumo トップに戻る',
    subtitle: '大相撲の番付・取組結果・力士プロフィール。読み取り専用、認証不要。',
    overviewTitle: 'サーバー概要',
    overview: '<strong>o-sumo MCP サーバー</strong>は、大相撲の最新番付・過去アーカイブ、取組日程と勝敗結果、力士名鑑プロフィールを AI アシスタント（Claude、ChatGPT、Grok Build、Muse等）から直接検索・参照できるようにする公開リモート MCP サーバーです。',
    noAuth: '認証不要（APIキーなし）',
    readOnly: '完全読み取り専用 (Read-Only)',
    divisions: '幕内・十両・力士名鑑対応',
    connectionTitle: '接続 URL',
    connectionHelp: 'お使いの MCP 対応クライアントに以下のエンドポイント URL を登録してください。',
    endpointLabel: 'リモート MCP 接続 URL (Streamable HTTP)',
    endpointInputLabel: 'MCP 接続 URL',
    copy: 'URLをコピー',
    copied: 'コピー完了 ✓',
    installTitle: 'ワンクリック追加',
    installDescription: '対応クライアントに o-sumo MCP サーバーを追加します。',
    installGroupLabel: 'インストール方法',
    installCursor: 'Add to Cursor',
    installVscode: 'Add to VS Code',
    installClaude: 'Add to Claude',
    installClaudeCode: 'Claude Code コマンドをコピー',
    serverCard: `※ SEP-2127 準拠のサーバーカードは <a href="${serverCardUrl}">${serverCardUrl}</a> で提供されています。`,
    toolsTitle: '公開ツール一覧 (7 Tools)',
    toolsDescription: 'AI アシスタントはこのエンドポイントに接続することで、以下の7つのツールを自動的に呼び出すことができます。',
    examples: '引数の例:',
    or: 'または',
    defaultTournament: '（省略時は最新場所）',
    boutModes: '（modeは "result" または "schedule"）',
    noArgs: '（引数不要）',
    searchTitle: '力士検索',
    search: '四股名（漢字）または読み仮名（ひらがな・カタカナ）で現役・過去の力士を検索し、力士ID、現在位、プロフィールURLを返します。',
    profileTitle: '力士プロフィール',
    profile: '公式力士ID（数値）を指定して、身長、体重、出身地、所属部屋、初土俵、通算勝敗、幕内勝敗などの詳細データを取得します。',
    officialSearchTitle: '行司・呼出検索',
    officialSearch: '行司（ぎょうじ）や呼出（よびだし）を名前、読み仮名、本名、階級、所属部屋、公式データに記録された改名履歴（nameHistory）で検索します（空白・全角半角・ひらがな/カタカナを正規化）。queryを省略すると対象種別の全件を返し、検索時は total / count / truncated を返します。',
    officialProfileTitle: '行司・呼出プロフィール',
    officialProfile: '種別（gyoji / yobidashi）とIDを指定して、生年月日、出身地、初土俵（採用年月）、改名履歴などの詳細データを取得します。',
    banzukeTitle: '番付取得',
    banzuke: '幕内および十両の公式番付（東・西の格付け・力士名・出身地等）を取得します。場所の指定を省略した場合は最新場所の番付を返します。任意で division（makuuchi / juryo / all）と includeResults: false を指定できます。',
    torikumiTitle: '取組結果・日程',
    torikumi: '指定日付の幕内・十両の取組結果または対戦日程を取得します。勝敗、決まり手、対戦カードが確認できます。任意で mode（result / schedule）と division（makuuchi / juryo / all）を指定できます。',
    tournamentsTitle: '開催場所一覧',
    tournaments: '現在進行中の最新場所情報および過去アーカイブに収録されている全場所の一覧とリンク先を取得します。',
    setupTitle: 'クライアント別追加手順',
    setup: '各 AI クライアントでの設定例です。接続後は「o-sumo で大の里の最新プロフィールと成績を調べて」のように指示してください。',
    claude: `「Customize」→「Connectors」から「Add Connector」を選択。名前を <code>o-sumo</code>、URL に <code>${endpointUrl}</code> を指定し、認証は「No sign in」を選択します。`,
    claudeConfig: '設定ファイル（<code>claude_desktop_config.json</code>）で設定する場合:',
    claudeCode: 'CLI から以下のコマンドを1行実行するだけで MCP サーバーを追加できます:',
    chatgpt: `カスタム MCP サーバーを追加できる環境では、リモートサーバーの URL に <code>${endpointUrl}</code> を指定します。認証は不要です。`,
    cursorSettings: '<code>Settings</code> → <code>Features</code> → <code>MCP Servers</code> → <code>Add New MCP Server</code>',
    muse: '設定ファイルまたは拡張構成の <code>mcpServers</code> に追加します:',
    linksTitle: '関連リンク',
    home: 'o-sumo トップページ →',
    terms: '利用規約 (Terms of Service) →',
    privacy: 'プライバシーポリシー →',
    agents: 'AIエージェント向けガイド →',
    agentsPath: '/agents/',
    github: 'GitHub リポジトリ ↗',
    disclaimer: '本サービスは大相撲の公開情報をもとに提供されています。日本相撲協会の公式サービスではありません。',
  },
  en: {
    title: 'o-sumo MCP Server | Grand Sumo Archive',
    metaDescription: 'A public, read-only MCP server for Grand Sumo rankings, daily bout results, and wrestler profiles. No sign-in or API key required.',
    socialDescription: 'Look up official Grand Sumo rankings, bout results, and wrestler profiles from AI clients using the public o-sumo MCP server.',
    navLabel: 'Guide navigation',
    languageLabel: 'Page language',
    homeBack: '← Back to o-sumo',
    subtitle: MCP_SERVER_DESCRIPTION,
    overviewTitle: 'About the server',
    overview: 'The <strong>o-sumo MCP server</strong> lets AI assistants such as Claude, ChatGPT, Grok Build, and Muse look up current and archived Grand Sumo rankings, bout schedules and results, and wrestler profiles.',
    noAuth: 'No sign-in or API key',
    readOnly: 'Read-only',
    divisions: 'Makuuchi, juryo, and wrestler profiles',
    connectionTitle: 'Connection URL',
    connectionHelp: 'Add the following URL to an MCP-compatible client.',
    endpointLabel: 'Remote MCP Endpoint (Streamable HTTP)',
    endpointInputLabel: 'MCP Endpoint URL',
    copy: 'Copy URL',
    copied: 'Copied ✓',
    installTitle: 'One-click install',
    installDescription: 'Add the o-sumo MCP server to a supported client.',
    installGroupLabel: 'Install options',
    installCursor: 'Add to Cursor',
    installVscode: 'Add to VS Code',
    installClaude: 'Add to Claude',
    installClaudeCode: 'Copy Claude Code command',
    serverCard: `The SEP-2127 Server Card is available at <a href="${serverCardUrl}">${serverCardUrl}</a>.`,
    toolsTitle: 'Available tools (7)',
    toolsDescription: 'Once connected, your AI assistant can call these seven tools.',
    examples: 'Example arguments:',
    or: 'or',
    defaultTournament: '(defaults to the latest tournament)',
    boutModes: '(mode is "result" or "schedule")',
    noArgs: '(no arguments needed)',
    searchTitle: 'Search for wrestlers',
    search: 'Search active and former wrestlers by shikona (kanji) or reading (hiragana or katakana). Returns wrestler IDs, ranks, and profile URLs.',
    profileTitle: 'Wrestler profile',
    profile: 'Look up a wrestler by official numeric ID. Returns height, weight, hometown, stable, debut, and career and top-division records.',
    officialSearchTitle: 'Search gyoji & yobidashi',
    officialSearch: 'Search gyoji (referees) and yobidashi (callers) by name, reading, real name, rank, affiliation, or recorded nameHistory, ignoring spaces, width, and hiragana/katakana differences. Omit query to return the full list; responses include total, count, and truncated.',
    officialProfileTitle: 'Gyoji & yobidashi profile',
    officialProfile: 'Look up a gyoji or yobidashi by kind and numeric ID. Returns birth date, hometown, adoption date, and nameHistory when available.',
    banzukeTitle: 'Banzuke rankings',
    banzuke: 'Get the official makuuchi and juryo rankings, including East and West ranks, names, and hometowns. Omit the tournament to get the latest banzuke. Optional division (makuuchi / juryo / all) and includeResults: false are supported.',
    torikumiTitle: 'Bout results and schedules',
    torikumi: 'Get makuuchi and juryo bouts for a specific date. Results include winners and winning techniques; schedules include the matchups. Optional mode (result / schedule) and division (makuuchi / juryo / all) are supported.',
    tournamentsTitle: 'List tournaments',
    tournaments: 'List the current tournament and past tournaments in the archive, with links.',
    setupTitle: 'Set up your client',
    setup: 'Follow the instructions for your AI client. After connecting, try asking: “Use o-sumo to find Onosato’s latest profile and record.”',
    claude: `In Customize → Connectors, choose Add Connector. Set the name to <code>o-sumo</code> and the URL to <code>${endpointUrl}</code>, then choose No sign in.`,
    claudeConfig: 'To configure it in <code>claude_desktop_config.json</code>:',
    claudeCode: 'Run this command to add the MCP server:',
    chatgpt: `If your ChatGPT environment supports custom MCP servers, add a remote server with the URL <code>${endpointUrl}</code>. No authentication is required.`,
    cursorSettings: '<code>Settings</code> → <code>Features</code> → <code>MCP Servers</code> → <code>Add New MCP Server</code>',
    muse: 'Add the server to <code>mcpServers</code> in the client or extension configuration:',
    linksTitle: 'Related links',
    home: 'o-sumo home →',
    terms: 'Terms of Service →',
    privacy: 'Privacy Policy →',
    agents: 'Guide for AI agents →',
    agentsPath: '/agents/en',
    github: 'GitHub repository ↗',
    disclaimer: 'This site draws on publicly available Grand Sumo information. It is not an official Japan Sumo Association service.',
  },
} as const;

function escapeHtmlAttribute(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return char;
    }
  });
}

function languageLink(target: McpLandingLanguage, current: McpLandingLanguage): string {
  const label = target === 'ja' ? '日本語' : 'English';
  return `<a href="${landingPaths[target]}" lang="${target}" hreflang="${target}"${target === current ? ' aria-current="page"' : ''}>${label}</a>`;
}

export function renderMcpLandingHtml(language: McpLandingLanguage): string {
  const t = landingCopy[language];
  const pageUrl = `https://osada.us${landingPaths[language]}`;

  return `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#1a3a52">
  <meta name="description" content="${t.metaDescription}">
  <meta property="og:title" content="${t.title}">
  <meta property="og:description" content="${t.socialDescription}">
  <meta property="og:url" content="${pageUrl}">
  <meta property="og:image" content="https://osada.us/images/og-default.jpg">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="o-sumo">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${t.title}">
  <meta name="twitter:description" content="${t.socialDescription}">
  <title>${t.title}</title>
  <link rel="canonical" href="${pageUrl}">
  <link rel="alternate" hreflang="ja" href="${endpointUrl}">
  <link rel="alternate" hreflang="en" href="${endpointUrl}/en">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@400;500;600;700;800&family=Source+Serif+4:opsz,wght@8..60,400;8..60,500;8..60,600;8..60,700;8..60,800&display=swap">
  <script>
    (function () {
      var theme = 'light';
      try {
        var stored = localStorage.getItem('o-sumo-theme');
        if (stored === 'light' || stored === 'dark') theme = stored;
        else if (window.matchMedia('(prefers-color-scheme: dark)').matches) theme = 'dark';
      } catch (e) {}
      document.documentElement.setAttribute('data-theme', theme);
      var themeColor = document.querySelector('meta[name="theme-color"]');
      if (themeColor) themeColor.setAttribute('content', theme === 'dark' ? '#111319' : '#1a3a52');
    })();
  </script>
  <style>
    :root {
      --ink: #1a1a1a;
      --surface: #fdfaf5;
      --surface-container: #f5f2eb;
      --surface-card: #ffffff;
      --primary: #1d3a5f;
      --secondary: #735c00;
      --secondary-gold: #fed65b;
      --accent: #c2410c;
      --muted: #5f6368;
      --border-subtle: rgba(208, 197, 175, 0.4);
      --header-bg: #14171f;
      --header-text: #f5efde;
      --code-bg: #f4f3ee;
      --code-color: #1a1a1a;
      --tag-bg: #ece8dc;
      --tag-text: #4a453e;
      --shadow-soft: 0 4px 20px rgba(0, 0, 0, 0.04);
      --texture: url("data:image/svg+xml,%3Csvg width='96' height='96' viewBox='0 0 96 96' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 18h96M0 42h96M0 66h96M0 90h96' stroke='%23b58b5f' stroke-opacity='.14' stroke-width='1'/%3E%3Cpath d='M8 0v96M40 0v96M72 0v96' stroke='%231a1a1a' stroke-opacity='.035' stroke-width='1'/%3E%3C/svg%3E");
    }

    [data-theme='dark'] {
      --ink: #c1c6d9;
      --surface: #111319;
      --surface-container: #191c24;
      --surface-card: #1f232e;
      --primary: #c1c6d9;
      --secondary: #fed65b;
      --secondary-gold: #fed65b;
      --accent: #ff8a65;
      --muted: #97a1bc;
      --border-subtle: rgba(193, 198, 217, 0.15);
      --header-bg: #0b0c10;
      --header-text: #f5efde;
      --code-bg: #161820;
      --code-color: #e2e8f0;
      --tag-bg: #272c3a;
      --tag-text: #cbd5e1;
      --shadow-soft: 0 4px 20px rgba(0, 0, 0, 0.25);
      --texture: none;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      border-radius: 0;
    }

    html {
      font-size: 16px;
    }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: 'Source Serif 4', 'Shippori Mincho', 'Yu Mincho', 'Hiragino Mincho ProN', serif;
      background-color: var(--surface);
      background-image: var(--texture);
      background-attachment: fixed;
      color: var(--ink);
      line-height: 1.8;
      letter-spacing: 0.02em;
    }

    a {
      color: var(--secondary);
      text-decoration: underline;
      text-underline-offset: 3px;
      transition: opacity 0.2s ease;
    }

    a:hover {
      opacity: 0.8;
    }

    /* Header */
    .mcp-header {
      background-color: var(--header-bg);
      background-image:
        linear-gradient(120deg, rgba(13, 14, 18, 0.92) 0%, rgba(20, 24, 33, 0.88) 100%),
        url('/images/header-bg.jpg');
      background-size: cover;
      background-position: center;
      color: var(--header-text);
      padding: 3.5rem 1.25rem 2.5rem;
      text-align: center;
      position: relative;
      border-bottom: 3px solid #735c00;
    }

    .mcp-nav {
      position: absolute;
      top: 1rem;
      left: 1.25rem;
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .mcp-language-switch {
      display: inline-flex;
      gap: 0.75rem;
      align-items: center;
      padding-inline-start: 0.85rem;
      border-inline-start: 1px solid rgba(245, 239, 222, 0.35);
    }

    .mcp-language-switch a[aria-current="page"] {
      color: var(--secondary-gold);
      font-weight: 700;
      opacity: 1;
    }

    .mcp-nav a {
      color: var(--header-text);
      text-decoration: none;
      font-size: 0.9rem;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      opacity: 0.85;
    }

    .mcp-nav a:hover {
      opacity: 1;
      text-decoration: underline;
    }

    .mcp-badge {
      display: inline-block;
      padding: 0.25rem 0.75rem;
      font-size: 0.75rem;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      background: rgba(254, 214, 91, 0.15);
      color: #fed65b;
      border: 1px solid rgba(254, 214, 91, 0.35);
      margin-bottom: 1rem;
      font-weight: 600;
    }

    .mcp-title {
      font-size: clamp(2rem, 5vw, 2.75rem);
      margin: 0 0 0.5rem;
      font-weight: 700;
      letter-spacing: 0.04em;
    }

    .mcp-subtitle {
      font-size: clamp(1rem, 2.5vw, 1.15rem);
      color: #cbd5e1;
      max-width: 680px;
      margin: 0 auto;
      line-height: 1.6;
    }

    /* Container */
    .mcp-container {
      max-width: 920px;
      margin: 0 auto;
      padding: 2.5rem 1.25rem 4rem;
      display: flex;
      flex-direction: column;
      gap: 3rem;
    }

    /* Section Cards */
    .mcp-section {
      background: var(--surface-card);
      padding: clamp(1.5rem, 3.5vw, 2.25rem);
      border: 1px solid var(--border-subtle);
      box-shadow: var(--shadow-soft);
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .mcp-section-title {
      font-size: clamp(1.35rem, 3vw, 1.65rem);
      margin: 0;
      padding-bottom: 0.75rem;
      border-bottom: 2px solid var(--secondary);
      display: flex;
      align-items: center;
      gap: 0.5rem;
      letter-spacing: 0.03em;
    }

    .mcp-section-desc {
      margin: 0;
      font-size: 0.98rem;
      line-height: 1.8;
    }

    /* Endpoint Box */
    .endpoint-card {
      background: var(--surface-container);
      padding: 1.25rem;
      border-left: 4px solid var(--secondary);
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .endpoint-label {
      font-size: 0.85rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
    }

    .endpoint-input-group {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .endpoint-input {
      flex: 1 1 300px;
      font-family: 'SFMono-Regular', Consolas, Menlo, monospace;
      font-size: 1rem;
      padding: 0.65rem 0.9rem;
      background: var(--surface-card);
      color: var(--ink);
      border: 1px solid var(--border-subtle);
      outline: none;
    }

    .endpoint-input:focus {
      border-color: var(--primary);
    }

    .copy-btn {
      padding: 0.65rem 1.25rem;
      font-family: 'Source Serif 4', 'Shippori Mincho', serif;
      font-weight: 700;
      font-size: 0.9rem;
      background: #1a1a1a;
      color: #ffffff;
      border: none;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.4rem;
      transition: background 0.2s ease;
      white-space: nowrap;
    }

    [data-theme='dark'] .copy-btn {
      background: #fed65b;
      color: #111319;
    }

    .copy-btn:hover {
      background: #333333;
    }

    [data-theme='dark'] .copy-btn:hover {
      background: #e6c14f;
    }

    .copy-btn.copied,
    .install-btn.copied {
      background: #2e7d32 !important;
      color: #ffffff !important;
    }

    /* Spec Pill Row */
    .spec-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.5rem;
    }

    .spec-pill {
      font-size: 0.8rem;
      padding: 0.2rem 0.6rem;
      background: var(--tag-bg);
      color: var(--tag-text);
      font-weight: 500;
    }

    /* Tool List */
    .tool-list {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      margin-top: 0.5rem;
    }

    .tool-item {
      background: var(--surface-container);
      padding: 1.1rem 1.25rem;
      border-left: 3px solid var(--border-subtle);
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }

    .tool-item:hover {
      border-left-color: var(--secondary);
    }

    .tool-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .tool-name {
      font-family: 'SFMono-Regular', Consolas, Menlo, monospace;
      font-size: 1.05rem;
      font-weight: 700;
      color: var(--primary);
    }

    [data-theme='dark'] .tool-name {
      color: var(--secondary-gold);
    }

    .tool-desc {
      margin: 0;
      font-size: 0.95rem;
      line-height: 1.6;
    }

    .tool-args {
      font-size: 0.85rem;
      font-family: 'SFMono-Regular', Consolas, Menlo, monospace;
      background: var(--code-bg);
      color: var(--code-color);
      padding: 0.4rem 0.65rem;
      border: 1px dashed var(--border-subtle);
      overflow-x: auto;
    }

    /* Client Setup Grid */
    .client-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 1.25rem;
      margin-top: 0.5rem;
    }

    .client-card {
      min-width: 0;
      background: var(--surface-container);
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      border: 1px solid var(--border-subtle);
    }

    .client-title {
      font-size: 1.1rem;
      font-weight: 700;
      margin: 0;
      display: flex;
      align-items: center;
      gap: 0.4rem;
      color: var(--ink);
    }

    .client-desc {
      font-size: 0.88rem;
      margin: 0;
      line-height: 1.6;
      color: var(--ink);
    }

    .code-snippet {
      font-family: 'SFMono-Regular', Consolas, Menlo, monospace;
      font-size: 0.8rem;
      background: var(--code-bg);
      color: var(--code-color);
      padding: 0.6rem 0.75rem;
      overflow-x: auto;
      line-height: 1.5;
      margin: 0;
      border: 1px solid var(--border-subtle);
    }

    /* Links & Footer */
    .mcp-links-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 0.75rem;
    }

    .mcp-link-btn {
      display: block;
      padding: 0.75rem 1rem;
      background: var(--surface-container);
      border: 1px solid var(--border-subtle);
      text-decoration: none;
      color: var(--ink);
      font-size: 0.9rem;
      font-weight: 600;
      transition: background 0.15s ease, border-color 0.15s ease;
    }

    .mcp-link-btn:hover {
      background: var(--surface-card);
      border-color: var(--secondary);
    }

    .install-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      min-width: 0;
      min-height: 44px;
      padding: 0.75rem 1rem;
      font-family: inherit;
      font-size: 0.9rem;
      font-weight: 600;
      line-height: 1.4;
      text-align: center;
      white-space: normal;
      cursor: pointer;
      text-decoration: none;
      color: var(--ink);
      background: var(--surface-container);
      border: 1px solid var(--border-subtle);
      transition: background 0.15s ease, border-color 0.15s ease;
    }

    .install-btn:hover {
      background: var(--surface-card);
      border-color: var(--secondary);
    }

    .install-btn:focus-visible {
      outline: 2px solid var(--secondary);
      outline-offset: 2px;
    }

    .install-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 0.75rem;
    }

    .mcp-footer {
      text-align: center;
      font-size: 0.85rem;
      color: var(--muted);
      padding: 2rem 1.25rem;
      border-top: 1px solid var(--border-subtle);
    }

    @media (max-width: 600px) {
      .mcp-header {
        padding: 3rem 1rem 2rem;
      }
      .mcp-nav {
        position: static;
        margin-bottom: 1rem;
        justify-content: center;
      }
      .mcp-container {
        padding: 1.5rem 1rem 3rem;
        gap: 2rem;
      }
      .client-grid {
        grid-template-columns: 1fr;
      }
      .install-grid {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>

  <header class="mcp-header">
    <nav class="mcp-nav" aria-label="${t.navLabel}">
      <a href="https://osada.us/">${t.homeBack}</a>
      <span class="mcp-language-switch" role="group" aria-label="${t.languageLabel}">
        ${languageLink('ja', language)}
        ${languageLink('en', language)}
      </span>
    </nav>
    <span class="mcp-badge">Model Context Protocol</span>
    <h1 class="mcp-title">${MCP_SERVER_TITLE}</h1>
    <p class="mcp-subtitle">${t.subtitle}</p>
  </header>

  <main class="mcp-container">

    <!-- 1. サーバー概要 -->
    <section class="mcp-section">
      <h2 class="mcp-section-title">${t.overviewTitle}</h2>
      <p class="mcp-section-desc">
        ${t.overview}
      </p>
      <div class="spec-badges">
        <span class="spec-pill">✓ ${t.noAuth}</span>
        <span class="spec-pill">✓ ${t.readOnly}</span>
        <span class="spec-pill">✓ Streamable HTTP</span>
        <span class="spec-pill">✓ ${t.divisions}</span>
      </div>
    </section>

    <!-- 2. 接続 URL -->
    <section class="mcp-section">
      <h2 class="mcp-section-title">${t.connectionTitle}</h2>
      <p class="mcp-section-desc">
        ${t.connectionHelp}
      </p>
      <div class="endpoint-card">
        <span class="endpoint-label">${t.endpointLabel}</span>
        <div class="endpoint-input-group">
          <input
            id="endpoint-input"
            class="endpoint-input"
            type="text"
            readonly
            value="${endpointUrl}"
            aria-label="${t.endpointInputLabel}"
            onclick="this.select()"
          />
          <button id="copy-btn" class="copy-btn" type="button" onclick="copyEndpoint()" data-copied-label="${t.copied}">
            ${t.copy}
          </button>
        </div>
      </div>
      <p class="mcp-section-desc" style="font-size: 0.88rem; color: var(--muted); margin: 0;">
        ${t.serverCard}
      </p>
    </section>

    <!-- 2.5 ワンクリック追加 -->
    <section class="mcp-section">
      <h2 class="mcp-section-title">${t.installTitle}</h2>
      <p class="mcp-section-desc">
        ${t.installDescription}
      </p>
      <div class="install-grid" role="group" aria-label="${t.installGroupLabel}">
        <a class="mcp-link-btn install-btn" href="${escapeHtmlAttribute(installLinks.cursor)}" target="_blank" rel="noopener noreferrer">${t.installCursor}</a>
        <a class="mcp-link-btn install-btn" href="${escapeHtmlAttribute(installLinks.vscode)}" target="_blank" rel="noopener noreferrer">${t.installVscode}</a>
        <a class="mcp-link-btn install-btn" href="${escapeHtmlAttribute(installLinks.claude)}" target="_blank" rel="noopener noreferrer">${t.installClaude}</a>
        <button id="claude-code-copy-btn" class="mcp-link-btn install-btn" type="button" onclick="copyClaudeCode()" data-copy-text="${escapeHtmlAttribute(claudeCodeCommand)}" data-copied-label="${t.copied}">${t.installClaudeCode}</button>
      </div>
    </section>

    <!-- 3. 公開ツール一覧（7点） -->
    <section class="mcp-section">
      <h2 class="mcp-section-title">${t.toolsTitle}</h2>
      <p class="mcp-section-desc">
        ${t.toolsDescription}
      </p>

      <div class="tool-list">
        <!-- 1. search_rikishi -->
        <div class="tool-item">
          <div class="tool-header">
            <span class="tool-name">search_rikishi</span>
            <span class="spec-pill">${t.searchTitle}</span>
          </div>
          <p class="tool-desc">
            ${t.search}
          </p>
          <div class="tool-args">${t.examples} { "query": "大の里" } ${t.or} { "query": "おおのさと" }</div>
        </div>

        <!-- 2. get_rikishi_profile -->
        <div class="tool-item">
          <div class="tool-header">
            <span class="tool-name">get_rikishi_profile</span>
            <span class="spec-pill">${t.profileTitle}</span>
          </div>
          <p class="tool-desc">
            ${t.profile}
          </p>
          <div class="tool-args">${t.examples} { "id": 4227 }</div>
        </div>

        <!-- 3. search_officials -->
        <div class="tool-item">
          <div class="tool-header">
            <span class="tool-name">search_officials</span>
            <span class="spec-pill">${t.officialSearchTitle}</span>
          </div>
          <p class="tool-desc">
            ${t.officialSearch}
          </p>
          <div class="tool-args">${t.examples} { "query": "市造", "kind": "yobidashi" } ${t.or} { "kind": "gyoji" }</div>
        </div>

        <!-- 4. get_official_profile -->
        <div class="tool-item">
          <div class="tool-header">
            <span class="tool-name">get_official_profile</span>
            <span class="spec-pill">${t.officialProfileTitle}</span>
          </div>
          <p class="tool-desc">
            ${t.officialProfile}
          </p>
          <div class="tool-args">${t.examples} { "kind": "yobidashi", "id": 1949 }</div>
        </div>

        <!-- 5. get_banzuke -->
        <div class="tool-item">
          <div class="tool-header">
            <span class="tool-name">get_banzuke</span>
            <span class="spec-pill">${t.banzukeTitle}</span>
          </div>
          <p class="tool-desc">
            ${t.banzuke}
          </p>
          <div class="tool-args">${t.examples} { "monthKey": "202609", "division": "makuuchi", "includeResults": false } ${t.defaultTournament}</div>
        </div>

        <!-- 6. get_torikumi -->
        <div class="tool-item">
          <div class="tool-header">
            <span class="tool-name">get_torikumi</span>
            <span class="spec-pill">${t.torikumiTitle}</span>
          </div>
          <p class="tool-desc">
            ${t.torikumi}
          </p>
          <div class="tool-args">${t.examples} { "pathDate": "20260927", "mode": "result", "division": "makuuchi" } ${t.boutModes}</div>
        </div>

        <!-- 7. list_basho -->
        <div class="tool-item">
          <div class="tool-header">
            <span class="tool-name">list_basho</span>
            <span class="spec-pill">${t.tournamentsTitle}</span>
          </div>
          <p class="tool-desc">
            ${t.tournaments}
          </p>
          <div class="tool-args">${t.examples} {} ${t.noArgs}</div>
        </div>
      </div>
    </section>

    <!-- 4. クライアント別追加手順 -->
    <section class="mcp-section">
      <h2 class="mcp-section-title">${t.setupTitle}</h2>
      <p class="mcp-section-desc">
        ${t.setup}
      </p>

      <div class="client-grid">
        <!-- Claude -->
        <div class="client-card">
          <h3 class="client-title">Claude (Desktop / Web)</h3>
          <p class="client-desc">
            ${t.claude}
          </p>
          <p class="client-desc">${t.claudeConfig}</p>
          <pre class="code-snippet"><code>{
  "mcpServers": {
    "o-sumo": {
      "url": "${endpointUrl}"
    }
  }
}</code></pre>
        </div>

        <!-- Claude Code -->
        <div class="client-card">
          <h3 class="client-title">Claude Code</h3>
          <p class="client-desc">
            ${t.claudeCode}
          </p>
          <pre class="code-snippet"><code>claude mcp add --transport http osumo ${endpointUrl}</code></pre>
        </div>

        <!-- ChatGPT -->
        <div class="client-card">
          <h3 class="client-title">ChatGPT</h3>
          <p class="client-desc">
            ${t.chatgpt}
          </p>
        </div>

        <!-- Grok Build -->
        <div class="client-card">
          <h3 class="client-title">Grok Build</h3>
          <p class="client-desc">
            ${t.cursorSettings}
          </p>
          <p class="client-desc">
            Type: <code>HTTP</code><br>
            Name: <code>o-sumo</code><br>
            URL: <code>${endpointUrl}</code>
          </p>
        </div>

        <!-- Muse / Antigravity / Gemini CLI -->
        <div class="client-card">
          <h3 class="client-title">Muse / Antigravity</h3>
          <p class="client-desc">
            ${t.muse}
          </p>
          <pre class="code-snippet"><code>{
  "mcpServers": {
    "o-sumo": {
      "url": "${endpointUrl}"
    }
  }
}</code></pre>
        </div>
      </div>
    </section>

    <!-- 5. 関連リンク -->
    <section class="mcp-section">
      <h2 class="mcp-section-title">${t.linksTitle}</h2>
      <div class="mcp-links-grid">
        <a class="mcp-link-btn" href="https://osada.us/">${t.home}</a>
        <a class="mcp-link-btn" href="https://osada.us/terms/">${t.terms}</a>
        <a class="mcp-link-btn" href="https://osada.us/privacy/">${t.privacy}</a>
        <a class="mcp-link-btn" href="https://osada.us${t.agentsPath}">${t.agents}</a>
        <a class="mcp-link-btn" href="https://github.com/dai/o-sumo" target="_blank" rel="noopener noreferrer">${t.github}</a>
      </div>
    </section>

  </main>

  <footer class="mcp-footer">
    <p>© 2026 o-sumo (縦綱). All about the OO-SUMO.</p>
    <p style="font-size: 0.8rem; margin-top: 0.25rem;">
      ${t.disclaimer}
    </p>
  </footer>

  <script>
    function copyText(text, button, fallbackInput) {
      var handleSuccess = function () {
        var prevText = button.innerText;
        button.innerText = button.dataset.copiedLabel;
        button.classList.add('copied');
        setTimeout(function () {
          button.innerText = prevText;
          button.classList.remove('copied');
        }, 2000);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(handleSuccess).catch(function () {
          fallbackCopy();
        });
      } else {
        fallbackCopy();
      }

      function fallbackCopy() {
        var input = fallbackInput;
        var temporary = null;
        if (!input) {
          temporary = document.createElement('textarea');
          temporary.value = text;
          temporary.setAttribute('readonly', '');
          temporary.style.position = 'absolute';
          temporary.style.left = '-9999px';
          temporary.style.opacity = '0';
          document.body.appendChild(temporary);
          input = temporary;
        }
        try {
          input.select();
          if (typeof input.setSelectionRange === 'function') {
            input.setSelectionRange(0, input.value.length);
          }
          document.execCommand('copy');
          handleSuccess();
        } catch (e) {
        } finally {
          if (temporary) {
            temporary.remove();
          }
        }
      }
    }

    function copyEndpoint() {
      copyText("${endpointUrl}", document.getElementById('copy-btn'), document.getElementById('endpoint-input'));
    }

    function copyClaudeCode() {
      var button = document.getElementById('claude-code-copy-btn');
      copyText(button.dataset.copyText, button, null);
    }
  </script>
</body>
</html>`;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { DisciplineCode } from '../types/rankings';
import { getCountryDisplayName, getCountryFlagCode } from '../utils/countries';

export type Locale = 'en' | 'zh-CN' | 'ms-MY';

export const LOCALE_STORAGE_KEY = 'shuttlerank:locale:v1';

export const LOCALE_OPTIONS: ReadonlyArray<{
  value: Locale;
  shortLabel: string;
  nativeName: string;
}> = [
  { value: 'en', shortLabel: 'EN', nativeName: 'English' },
  { value: 'zh-CN', shortLabel: '简体中文', nativeName: '简体中文' },
  { value: 'ms-MY', shortLabel: 'Melayu', nativeName: 'Bahasa Melayu (Malaysia)' },
];

const DISCIPLINE_LABELS: Record<Locale, Record<DisciplineCode, string>> = {
  en: {
    MS: "Men's Singles",
    WS: "Women's Singles",
    MD: "Men's Doubles",
    WD: "Women's Doubles",
    XD: 'Mixed Doubles',
  },
  'zh-CN': {
    MS: '男子单打',
    WS: '女子单打',
    MD: '男子双打',
    WD: '女子双打',
    XD: '混合双打',
  },
  'ms-MY': {
    MS: 'Perseorangan Lelaki',
    WS: 'Perseorangan Wanita',
    MD: 'Beregu Lelaki',
    WD: 'Beregu Wanita',
    XD: 'Beregu Campuran',
  },
};

const COUNTRY_OVERRIDES: Record<Exclude<Locale, 'en'>, Record<string, string>> = {
  'zh-CN': {
    CHN: '中国',
    KOR: '韩国',
    DEN: '丹麦',
    INA: '印度尼西亚',
    JPN: '日本',
    MAS: '马来西亚',
    TPE: '中华台北',
    IND: '印度',
    THA: '泰国',
    FRA: '法国',
    ESP: '西班牙',
    HKG: '中国香港',
    MAC: '中国澳门',
    SGP: '新加坡',
    SIN: '新加坡',
    USA: '美国',
    CAN: '加拿大',
    ENG: '英格兰',
    GBR: '英国',
    SCO: '苏格兰',
    WAL: '威尔士',
    NIR: '北爱尔兰',
    NED: '荷兰',
    GER: '德国',
    BUL: '保加利亚',
    AUS: '澳大利亚',
    BRA: '巴西',
    GUA: '危地马拉',
    VIE: '越南',
    IRL: '爱尔兰',
    BEL: '比利时',
    FIN: '芬兰',
    SWE: '瑞典',
    SUI: '瑞士',
    TUR: '土耳其',
    UKR: '乌克兰',
    CZE: '捷克',
    POL: '波兰',
    EST: '爱沙尼亚',
    ISR: '以色列',
    MEX: '墨西哥',
    PER: '秘鲁',
    NZL: '新西兰',
    PHI: '菲律宾',
    MYA: '缅甸',
    AUT: '奥地利',
  },
  'ms-MY': {
    CHN: 'China',
    KOR: 'Korea Selatan',
    DEN: 'Denmark',
    INA: 'Indonesia',
    JPN: 'Jepun',
    MAS: 'Malaysia',
    TPE: 'Chinese Taipei',
    IND: 'India',
    THA: 'Thailand',
    FRA: 'Perancis',
    ESP: 'Sepanyol',
    HKG: 'Hong Kong',
    MAC: 'Macau',
    SGP: 'Singapura',
    SIN: 'Singapura',
    USA: 'Amerika Syarikat',
    CAN: 'Kanada',
    ENG: 'England',
    GBR: 'Great Britain',
    SCO: 'Scotland',
    WAL: 'Wales',
    NIR: 'Ireland Utara',
    NED: 'Belanda',
    GER: 'Jerman',
    BUL: 'Bulgaria',
    AUS: 'Australia',
    BRA: 'Brazil',
    GUA: 'Guatemala',
    VIE: 'Vietnam',
    IRL: 'Ireland',
    BEL: 'Belgium',
    FIN: 'Finland',
    SWE: 'Sweden',
    SUI: 'Switzerland',
    TUR: 'Turki',
    UKR: 'Ukraine',
    CZE: 'Czechia',
    POL: 'Poland',
    EST: 'Estonia',
    ISR: 'Israel',
    MEX: 'Mexico',
    PER: 'Peru',
    NZL: 'New Zealand',
    PHI: 'Filipina',
    MYA: 'Myanmar',
    AUT: 'Austria',
  },
};

const EN_DICT = {
  // Global & Accessibility
  'app.skipToMain': 'Skip to main content',
  'app.quickDisciplineSwitcher': 'Quick BWF discipline switcher',
  'app.calculatingLiveStandings': 'Calculating Live Standings',
  'app.latestBwfUpdate': 'Latest BWF Update',
  'app.docTitle.watchlist': 'Watchlist | ShuttleRank',
  'app.docTitle.compare': '{discipline} head-to-head | ShuttleRank',
  'app.docTitle.rankings': '{discipline} {mode} | ShuttleRank',
  'app.modeSuffix.live': 'live rankings',
  'app.modeSuffix.world': 'official rankings',
  'app.modeSuffix.race': 'World Tour race',

  // Theme & Language Selectors
  'theme.ariaLabel': 'Color theme',
  'theme.system': 'System',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'lang.ariaLabel': 'Display language',

  // Sidebar
  'sidebar.closeMenu': 'Close navigation menu',
  'sidebar.navMenuAria': 'Navigation menu',
  'sidebar.disciplines': 'BWF disciplines',
  'sidebar.disciplinesAria': 'BWF disciplines',
  'sidebar.analysis': 'Analysis',
  'sidebar.analysisAria': 'Analysis views',
  'sidebar.liveStandings': 'Live standings',
  'sidebar.headToHead': 'Head-to-head',
  'sidebar.watchlist': 'Watchlist',
  'sidebar.liveFeed': 'BWF live feed',
  'sidebar.syncing': 'Syncing',

  // TopBar
  'topbar.watchlist': 'Watchlist',
  'topbar.headToHead': 'Head-to-head',
  'topbar.headToHeadShort': 'Head-to-head ({code})',
  'topbar.liveCalculated': 'Live calculated rankings',
  'topbar.officialBwf': 'Official BWF rankings',
  'topbar.worldTourRace': 'World Tour Finals race',
  'topbar.savedPlayers': 'Saved players',
  'topbar.openMenu': 'Open navigation menu',
  'topbar.breadcrumbAria': 'Breadcrumb',
  'topbar.syncingLiveData': 'Syncing live data',
  'topbar.refreshLiveData': 'Refresh live data',
  'topbar.syncing': 'Syncing...',

  // MobileBottomNav
  'mobileNav.ariaLabel': 'Primary mobile navigation',
  'mobileNav.standings': 'Standings',
  'mobileNav.headToHead': 'Head-to-head',
  'mobileNav.watchlist': 'Watchlist',

  // UpdateNotifierBanner
  'update.available': 'ShuttleRank v{version} is available',
  'update.current': '(current: v{version})',
  'update.download': 'Download update',
  'update.dismissAria': 'Dismiss update notification',

  // LeaderHero
  'hero.sectionAria': 'Discipline leader summary',
  'hero.arenaAlt': 'Championship badminton court with players competing over the net',
  'hero.mode.live': 'Live projected #1',
  'hero.mode.world': 'World #1',
  'hero.mode.race': 'Race to Finals 2027 #1',
  'hero.leadMargin': '+{points} pts over #2',
  'hero.raceRecord': '{count} tournaments played',
  'hero.rankedCount': '{count} ranked',
  'hero.careerPeak': 'Career peak #{rank} ({date})',
  'hero.fallbackTitle': '{discipline} rankings',
  'hero.raceFallbackTitle': 'Race to BWF World Tour Finals {year}',
  'hero.pointsLabel.live': 'Live projected points',
  'hero.pointsLabel.official': 'Official ranking points',
  'hero.pointsLabel.race': 'Official 2027 Race points',
  'hero.pointsLabel.titles': '2027 World Tour titles',
  'hero.inspectDossier': 'Inspect dossier',
  'hero.stat1.live': 'Active this week',
  'hero.stat1.world': 'Total ranked pool',
  'hero.stat1.race': '2027 Finals spots',
  'hero.stat1.liveSub': 'Across {count} graded events',
  'hero.stat1.worldSub': 'Official {code} entries',
  'hero.stat1.raceSub': 'Top 8 qualify · max 2/nation',
  'hero.stat2.points': 'Top 10 cutoff',
  'hero.stat2.race': 'Top 8 Finals cutoff',
  'hero.stat2.pointsFallback': 'Minimum Top 10 threshold',
  'hero.stat2.raceMeta': '{titles} titles · {finals} finals',
  'hero.stat2.raceFallback': 'Awaiting 2027 Race points',
  'hero.stat3.live': 'Biggest live climber',
  'hero.stat3.world': 'Biggest climber',
  'hero.stat3.race': 'Biggest Race climber',
  'hero.stat3.climberMeta': '+{spots} spots · Now #{rank}',
  'hero.stat3.racePoolSub': 'Official {code} Race entries',
  'hero.stat3.careerHighSub': 'Competitors at career peak',
  'hero.stat4.title': 'Leading nation (Top 50)',
  'hero.stat4.countMeta': '{count} in Top 50 ({code})',
  'hero.stat4.awaiting': 'Awaiting 2027 Race table',

  // CurrentWeekTournaments
  'week.sectionAria': 'Current week BWF tournaments',
  'week.mobileTitle': 'Current week · {week}',
  'week.mobileMeta': '{events} graded events · {matches} live matches',
  'week.hide': 'Hide',
  'week.events': 'Events',
  'week.eventsCount': 'Events ({count})',
  'week.desktopTitle': 'Current tournament week',
  'week.desktopMeta': 'Mon {start} to Sun {end} · {events} graded senior events · {matches} live matches scored',
  'week.bwfCalendar': 'BWF {year} calendar',
  'week.bwfSpecPdf': 'BWF spec PDF',
  'week.calendarShort': 'Calendar',
  'week.bwfSpecShort': 'BWF spec',
  'week.pointsTable': 'Points table',
  'week.pointsTitle': 'Official BWF points distribution',
  'week.pointsSubtitle': '52-week rolling window · Best 10 graded tournaments count',
  'week.pointsMatrixAria': 'BWF points distribution matrix',
  'week.pointsCaption': 'Official BWF points awarded by tournament grade and round',
  'week.gradeAndLevel': 'BWF grade and level',
  'week.noEvents': 'No BWF senior graded tournaments are scheduled during {week}.',
  'week.dateRange': '{start} to {end}',
  'week.matchesParsed': '{count} matches parsed',
  'week.wfSf': 'W / F / SF:',
  'week.liveResults': 'Live results',
  'week.bwfPage': 'BWF page',
  'week.col.winner': 'Winner',
  'week.col.finalist': 'Finalist',
  'week.col.sf': '3-4 (SF)',
  'week.col.qf': '5-8 (QF)',

  // RankingsTable
  'table.sectionAria': 'Live rankings table',
  'table.statusAnnouncement': 'Showing {start} to {end} of {total} {discipline} {mode}, sorted by {sortField} {sortDir}.',
  'table.caption': '{discipline} {mode}, showing {start} to {end} of {total} entries',
  'table.sortAsc': 'ascending',
  'table.sortDesc': 'descending',
  'table.modeDisplay.live': 'live calculated rankings',
  'table.modeDisplay.world': 'official world rankings',
  'table.modeDisplay.race': 'Race to BWF World Tour Finals 2027',
  'table.classificationAria': 'Ranking classification',
  'table.tab.mobile.live': 'Live',
  'table.tab.mobile.world': 'Official',
  'table.tab.mobile.race': '2027 Race',
  'table.tab.desktop.live': 'Live calculated',
  'table.tab.desktop.world': 'Official world',
  'table.tab.desktop.race': '2027 Tour Race',
  'table.searchPlaceholder.live': 'Search player, nation, or event...',
  'table.searchPlaceholder.other': 'Search player or nation...',
  'table.searchAria': 'Search player, pair, or nation',
  'table.clearSearchAria': 'Clear search query',
  'table.activeShort': 'Active',
  'table.activeThisWeek': 'Active this week',
  'table.filterNationAria': 'Filter by nation',
  'table.allNations': 'All nations',
  'table.sortByAria': 'Sort rankings by',
  'table.sort.rank': 'Sort: Rank',
  'table.sort.move': 'Sort: Move',
  'table.sort.points': 'Sort: Points',
  'table.sort.next': 'Sort: Next',
  'table.sort.max': 'Sort: Max',
  'table.sort.week': 'Sort: Week',
  'table.sort.delta': 'Sort: Delta',
  'table.sort.titles': 'Sort: Titles',
  'table.sort.name': 'Sort: Name',
  'table.rows': 'Rows',
  'table.rowsPerPageAria': 'Rows per page',
  'table.perPage': '{size} / page',
  'table.compareSelected': 'Compare selected (2)',
  'table.errorTitle': 'Unable to load live BWF standings',
  'table.retrySync': 'Retry live sync',
  'table.emptyTitle': 'No ranked players match your filters',
  'table.emptySubtitle': 'Try clearing your search or switching back to all nations.',
  'table.raceAwaitingTitle': 'Race to BWF World Tour Finals {year} has not started yet',
  'table.raceAwaitingSubtitle':
    'The 2026 World Tour Race has concluded. Official {year} HSBC Race to Finals standings will appear automatically as soon as BWF publishes the first {year} World Tour ranking update.',
  'table.clearFilters': 'Clear filters',
  'table.sortableAria': 'Sortable',
  'table.col.liveRank': 'Live rank',
  'table.col.rank': 'Rank',
  'table.col.liveMove': 'Live move',
  'table.col.move': 'Move',
  'table.col.finalsStatus': 'Finals status',
  'table.col.playerOrPair': 'Player or pair',
  'table.col.nation': 'Nation',
  'table.col.livePoints': 'Live points',
  'table.col.next': 'Next',
  'table.col.max': 'Max',
  'table.col.nextTitle': 'Live ranking points if winning next match',
  'table.col.maxTitle': 'Live ranking points if winning current tournament',
  'table.col.thisWeek': 'This week',
  'table.col.lastWeek': 'Last week',
  'table.col.lastWeekTitle':
    'Previous week completed tournament result and official ranking/points change',
  'table.lastWeekShort': 'Last wk',
  'table.ptsUnit': 'pts',
  'table.col.officialPts': 'Official pts',
  'table.col.points': 'Points',
  'table.col.racePoints': 'Race points',
  'table.col.tournaments': 'Events',
  'table.col.ptsChange': 'Pts change',
  'table.col.gapToLeader': 'Gap to #1',
  'table.col.titles2026': '2027 titles',
  'table.col.finals': 'Finals',
  'table.col.semis': 'Semis',
  'table.col.actions': 'Actions',
  'table.nextRoundTooltip': 'If winning next match ({round})',
  'table.winTitleTooltip': 'If winning tournament title',
  'table.notApplicableAria': 'Not applicable',
  'table.placesUpSr': 'places up',
  'table.placesDownSr': 'places down',
  'table.unchangedSr': 'unchanged',
  'table.qualified': 'Qualified',
  'table.qualifiedSeed': 'Qualified · #{seed}',
  'table.contender': 'Contender',
  'table.careerHigh': 'Career high',
  'table.peakShort': 'Peak',
  'table.defendingPts': '-{points} defending',
  'table.netPlus': 'net +{points}',
  'table.netMinus': 'net {points}',
  'table.outsideTop10': 'outside top 10',
  'table.titleSingular': 'title',
  'table.titlePlural': 'titles',
  'table.raceFinalsSemis': '{finals}F · {semis}SF',
  'table.raceEventsPlayed': '{count} events',
  'table.removeWatchlistAria': 'Remove {name} from watchlist',
  'table.addWatchlistAria': 'Add {name} to watchlist',
  'table.removeCompareAria': 'Remove {name} from comparison',
  'table.addCompareAria': 'Select {name} for head-to-head comparison',
  'table.paginationAria': 'Rankings pagination',
  'table.prev': 'Prev',
  'table.next': 'Next',
  'table.page': 'Page',
  'table.firstPageAria': 'First page',
  'table.prevPageAria': 'Previous page',
  'table.nextPageAria': 'Next page',
  'table.lastPageAria': 'Last page',
  'table.mobileRange': '{start} to {end} of {total}',
  'table.showingPrefix': 'Showing',
  'table.showingRange': '{start} to {end}',
  'table.showingOf': 'of',
  'table.matchesScope': ' matches (Top {scope} scope)',
  'table.rankedEntries': ' ranked entries',
  'table.bwfOfficialLink': 'BWF official world rankings',
  'table.bwfOfficialRaceLink': 'BWF official HSBC Race to Finals 2027',

  // PlayerDossierDrawer
  'dossier.rank': 'Rank #{rank}',
  'dossier.closeAria': 'Close player dossier',
  'dossier.inWatchlist': 'In watchlist',
  'dossier.addWatchlist': 'Add to watchlist',
  'dossier.headToHead': 'Head-to-head',
  'dossier.compareHeadToHead': 'Compare head-to-head',
  'dossier.rankingPoints': 'Ranking points',
  'dossier.weeklyMove': 'Weekly move',
  'dossier.careerPeak': 'Career peak',
  'dossier.gapTo1': 'Gap to #1: ',
  'dossier.gapPts': '-{points} pts',
  'dossier.currentLeader': 'Current leader',
  'dossier.nextSpot': 'Next spot (#{rank}): ',
  'dossier.ptsBehind': '{points} pts behind {name}',
  'dossier.liveBreakdownAria': 'Live points breakdown',
  'dossier.liveBreakdownTitle': 'Live points breakdown',
  'dossier.bestOf52': 'Best {slots} of 52 wks',
  'dossier.playedCount': ' · {count} played',
  'dossier.official': 'Official',
  'dossier.thisWeek': 'This week',
  'dossier.liveTotal': 'Live total',
  'dossier.nextWin': 'Next (Win {round})',
  'dossier.nextWinGeneric': 'Next match win',
  'dossier.maxTitle': 'Max (Win title)',
  'dossier.reconciliationNote': 'BWF prize-tier and V5/V6 adjustment',
  'dossier.removedFromTop10': 'Removed from Top 10 this week',
  'dossier.liveProjectedTotal': 'Live projected total',
  'dossier.ptsValue': '{points} pts',
  'dossier.showOutside': 'Show {count} other 52-week {unit} outside Top 10',
  'dossier.hideOutside': 'Hide {count} other 52-week {unit} outside Top 10',
  'dossier.tournamentSingular': 'tournament',
  'dossier.tournamentPlural': 'tournaments',
  'dossier.profileSectionAria': 'Athlete profile and 2026 tour results',
  'dossier.profileTitle': 'Athlete profile and 2026 BWF World Tour results',
  'dossier.peakLabel': 'Peak:',
  'dossier.retry': 'Retry',
  'dossier.bio': 'Bio',
  'dossier.tourSummary': 'Tour summary: ',
  'dossier.playingStyle': 'Playing style: ',
  'dossier.recentFinishes': '2026 BWF World Tour finishes',
  'dossier.closestRivals': 'Closest ranking rivals',
  'dossier.verifiedSources': 'Verified sources',
  'dossier.loadError': 'Unable to load player tournament form.',
  'dossier.loadHttpError': 'Failed to load live player dossier (HTTP {status}).',

  // WatchlistView
  'watchlist.emptyTitle': 'Your watchlist is empty',
  'watchlist.emptyDesc':
    'Star any player or doubles pair in the live rankings to monitor their position, weekly movement, and point totals in one place.',
  'watchlist.browseStandings': 'Browse live standings',
  'watchlist.sectionAria': 'Saved watchlist',
  'watchlist.title': 'Tracked players and pairs',
  'watchlist.subtitle':
    'Saved locally across all five BWF disciplines. Select any entry to open its discipline standings.',
  'watchlist.filterAria': 'Filter watchlist by discipline',
  'watchlist.all': 'All',
  'watchlist.trackedCount': '{count} tracked {unit}',
  'watchlist.entrySingular': 'entry',
  'watchlist.entryPlural': 'entries',
  'watchlist.tableCaption': 'Saved watchlist entries across BWF disciplines',
  'watchlist.col.discipline': 'Discipline',
  'watchlist.col.rank': 'Rank',
  'watchlist.col.move': 'Move',
  'watchlist.col.playerOrPair': 'Player or pair',
  'watchlist.col.nation': 'Nation',
  'watchlist.col.points': 'Points',
  'watchlist.col.lastSynced': 'Last synced',
  'watchlist.col.actions': 'Actions',
  'watchlist.openDisciplineAria': 'Open {discipline} rankings',

  // HeadToHeadView
  'h2h.sectionAria': 'Head-to-head comparison',
  'h2h.shuttleAlt': 'Tournament goose feather shuttlecock resting beside a badminton court line',
  'h2h.selectTwo': 'Select two competitors to compare',
  'h2h.subtitle': 'Head-to-head comparison · {discipline}',
  'h2h.disciplineAria': 'Comparison discipline',
  'h2h.loadingStandings': 'Loading {discipline} standings to populate head-to-head selectors...',
  'h2h.competitorA': 'Competitor A',
  'h2h.competitorB': 'Competitor B',
  'h2h.swapAria': 'Swap competitors',
  'h2h.rankMeta': 'Rank #{rank}',
  'h2h.peakMeta': ' · Peak #{rank}',
  'h2h.metric.points': 'BWF ranking points',
  'h2h.metric.titles': '2026 World Tour titles',
  'h2h.metric.deepRuns': '2026 semifinal+ finishes',
  'h2h.peakDate': 'Peak date: ',
  'h2h.matchupOverview': 'Matchup overview',
  'h2h.reload': 'Reload',
  'h2h.snapshot': 'Head-to-head snapshot',
  'h2h.recentEncounters': 'Recent tour encounters',
  'h2h.winner': 'Winner: {name}',
  'h2h.sources': 'Sources',
  'h2h.fetchError': 'Unable to fetch head-to-head record.',

  // Time helpers
  'time.justNow': 'Just now',
  'time.minutesAgo': '{n}m ago',
  'time.hoursAgo': '{n}h ago',
  'time.weekOfYear': 'Wk {week}, {year}',
} as const;

export type TranslationKey = keyof typeof EN_DICT;

const ZH_CN_DICT: Record<TranslationKey, string> = {
  // Global & Accessibility
  'app.skipToMain': '跳至主要内容',
  'app.quickDisciplineSwitcher': '快速切换 BWF 单项',
  'app.calculatingLiveStandings': '正在计算实时排名',
  'app.latestBwfUpdate': '最新 BWF 排名更新',
  'app.docTitle.watchlist': '关注列表 | ShuttleRank',
  'app.docTitle.compare': '{discipline} 交手记录 | ShuttleRank',
  'app.docTitle.rankings': '{discipline}{mode} | ShuttleRank',
  'app.modeSuffix.live': '实时排名',
  'app.modeSuffix.world': '官方世界排名',
  'app.modeSuffix.race': '总决赛积分榜',

  // Theme & Language Selectors
  'theme.ariaLabel': '界面主题',
  'theme.system': '系统',
  'theme.light': '浅色',
  'theme.dark': '深色',
  'lang.ariaLabel': '显示语言',

  // Sidebar
  'sidebar.closeMenu': '关闭导航菜单',
  'sidebar.navMenuAria': '导航菜单',
  'sidebar.disciplines': 'BWF 单项',
  'sidebar.disciplinesAria': 'BWF 单项',
  'sidebar.analysis': '分析工具',
  'sidebar.analysisAria': '分析视图',
  'sidebar.liveStandings': '实时排名',
  'sidebar.headToHead': '交手记录',
  'sidebar.watchlist': '关注列表',
  'sidebar.liveFeed': 'BWF 实时数据源',
  'sidebar.syncing': '同步中',

  // TopBar
  'topbar.watchlist': '关注列表',
  'topbar.headToHead': '交手记录',
  'topbar.headToHeadShort': '交手对比 ({code})',
  'topbar.liveCalculated': '实时计算排名',
  'topbar.officialBwf': 'BWF 官方排名',
  'topbar.worldTourRace': '总决赛积分榜',
  'topbar.savedPlayers': '已关注选手',
  'topbar.openMenu': '打开导航菜单',
  'topbar.breadcrumbAria': '当前位置',
  'topbar.syncingLiveData': '正在同步实时数据',
  'topbar.refreshLiveData': '刷新实时数据',
  'topbar.syncing': '同步中...',

  // MobileBottomNav
  'mobileNav.ariaLabel': '移动端主导航',
  'mobileNav.standings': '排名榜',
  'mobileNav.headToHead': '交手对比',
  'mobileNav.watchlist': '关注列表',

  // UpdateNotifierBanner
  'update.available': 'ShuttleRank v{version} 现已发布',
  'update.current': '（当前版本：v{version}）',
  'update.download': '下载更新',
  'update.dismissAria': '关闭更新提示',

  // LeaderHero
  'hero.sectionAria': '单项榜首概览',
  'hero.arenaAlt': '羽毛球锦标赛球场与隔网对阵画面',
  'hero.mode.live': '实时预测第 1',
  'hero.mode.world': '世界第 1',
  'hero.mode.race': '2027 总决赛积分第 1',
  'hero.leadMargin': '领先第 2 名 +{points} 分',
  'hero.raceRecord': '已参赛 {count} 站',
  'hero.rankedCount': '共 {count} 位上榜',
  'hero.careerPeak': '生涯最高 #{rank}（{date}）',
  'hero.fallbackTitle': '{discipline}排名',
  'hero.raceFallbackTitle': '{year} BWF 世界巡回赛总决赛积分榜',
  'hero.pointsLabel.live': '实时预测积分',
  'hero.pointsLabel.official': '官方世界排名积分',
  'hero.pointsLabel.race': '2027 总决赛官方积分',
  'hero.pointsLabel.titles': '2027 世界巡回赛冠军数',
  'hero.inspectDossier': '查看档案',
  'hero.stat1.live': '本周参赛选手',
  'hero.stat1.world': '官方上榜总数',
  'hero.stat1.race': '2027 总决赛席位',
  'hero.stat1.liveSub': '涵盖 {count} 项积分赛事',
  'hero.stat1.worldSub': '官方 {code} 排名条目',
  'hero.stat1.raceSub': '前八入围 · 每协会最多 2 席',
  'hero.stat2.points': '前十门槛积分',
  'hero.stat2.race': '前八总决赛门槛',
  'hero.stat2.pointsFallback': '前十最低积分线',
  'hero.stat2.raceMeta': '{titles} 冠 · {finals} 次决赛',
  'hero.stat2.raceFallback': '等待 2027 赛季积分更新',
  'hero.stat3.live': '本周最大涨幅',
  'hero.stat3.world': '本周最大上升',
  'hero.stat3.race': '总决赛榜最大上升',
  'hero.stat3.climberMeta': '上升 {spots} 位 · 现第 #{rank}',
  'hero.stat3.racePoolSub': '官方 {code} 巡回赛上榜人数',
  'hero.stat3.careerHighSub': '达到生涯最高排名选手',
  'hero.stat4.title': '领先协会（前 50）',
  'hero.stat4.countMeta': '前 50 占 {count} 席（{code}）',
  'hero.stat4.awaiting': '等待 2027 总决赛积分表',

  // CurrentWeekTournaments
  'week.sectionAria': '本周 BWF 积分赛事',
  'week.mobileTitle': '本周赛事 · {week}',
  'week.mobileMeta': '{events} 项积分赛事 · {matches} 场实时赛果',
  'week.hide': '收起',
  'week.events': '赛事',
  'week.eventsCount': '赛事 ({count})',
  'week.desktopTitle': '本周积分赛事',
  'week.desktopMeta': '周一 {start} 至周日 {end} · {events} 项成年积分赛事 · 已计入 {matches} 场实时赛果',
  'week.bwfCalendar': 'BWF {year} 赛历',
  'week.bwfSpecPdf': 'BWF 积分规则 PDF',
  'week.calendarShort': '赛历',
  'week.bwfSpecShort': '积分规则',
  'week.pointsTable': '积分对照表',
  'week.pointsTitle': 'BWF 官方赛事积分分配表',
  'week.pointsSubtitle': '52 周滚动窗口 · 取最高 10 站有效积分',
  'week.pointsMatrixAria': 'BWF 积分分配表',
  'week.pointsCaption': '按赛事级别和轮次划分的 BWF 官方排名积分',
  'week.gradeAndLevel': 'BWF 赛事级别',
  'week.noEvents': '{week} 期间暂无 BWF 成年组积分赛事。',
  'week.dateRange': '{start} 至 {end}',
  'week.matchesParsed': '已解析 {count} 场比赛',
  'week.wfSf': '冠 / 亚 / 四强：',
  'week.liveResults': '实时赛果',
  'week.bwfPage': 'BWF 官网',
  'week.col.winner': '冠军',
  'week.col.finalist': '亚军',
  'week.col.sf': '3-4 (四强)',
  'week.col.qf': '5-8 (八强)',

  // RankingsTable
  'table.sectionAria': '实时排名表',
  'table.statusAnnouncement': '正在显示第 {start} 至 {end} 条，共 {total} 条{discipline}{mode}，按 {sortField} {sortDir}排序。',
  'table.caption': '{discipline}{mode}，显示第 {start} 至 {end} 条，共 {total} 条',
  'table.sortAsc': '升序',
  'table.sortDesc': '降序',
  'table.modeDisplay.live': '实时计算排名',
  'table.modeDisplay.world': '官方世界排名',
  'table.modeDisplay.race': '2027 总决赛积分榜',
  'table.classificationAria': '排名分类',
  'table.tab.mobile.live': '实时',
  'table.tab.mobile.world': '官方',
  'table.tab.mobile.race': '2027 总决赛',
  'table.tab.desktop.live': '实时计算',
  'table.tab.desktop.world': '官方世界',
  'table.tab.desktop.race': '2027 总决赛积分',
  'table.searchPlaceholder.live': '搜索选手、协会或赛事...',
  'table.searchPlaceholder.other': '搜索选手或协会...',
  'table.searchAria': '搜索选手、组合或协会',
  'table.clearSearchAria': '清空搜索内容',
  'table.activeShort': '本周参赛',
  'table.activeThisWeek': '本周参赛',
  'table.filterNationAria': '按协会筛选',
  'table.allNations': '全部协会',
  'table.sortByAria': '排名排序方式',
  'table.sort.rank': '排序：排名',
  'table.sort.move': '排序：涨跌',
  'table.sort.points': '排序：积分',
  'table.sort.next': '排序：下轮',
  'table.sort.max': '排序：最高',
  'table.sort.week': '排序：本周',
  'table.sort.delta': '排序：分差',
  'table.sort.titles': '排序：冠军',
  'table.sort.name': '排序：姓名',
  'table.rows': '每页',
  'table.rowsPerPageAria': '每页显示行数',
  'table.perPage': '{size} 条/页',
  'table.compareSelected': '对比已选选手 (2)',
  'table.errorTitle': '无法加载 BWF 实时排名',
  'table.retrySync': '重试同步',
  'table.emptyTitle': '没有符合当前筛选条件的选手',
  'table.emptySubtitle': '请尝试清空搜索词或切换回“全部协会”。',
  'table.raceAwaitingTitle': '{year} BWF 世界巡回赛总决赛积分赛尚未开始',
  'table.raceAwaitingSubtitle':
    '2026 赛季总决赛积分赛已结束。BWF 官方发布 {year} 赛季首期世界巡回赛积分后，本页将自动同步展示官方数据。',
  'table.clearFilters': '清空筛选',
  'table.sortableAria': '可排序',
  'table.col.liveRank': '实时排名',
  'table.col.rank': '排名',
  'table.col.liveMove': '实时涨跌',
  'table.col.move': '涨跌',
  'table.col.finalsStatus': '总决赛资格',
  'table.col.playerOrPair': '选手 / 组合',
  'table.col.nation': '协会',
  'table.col.livePoints': '实时积分',
  'table.col.next': '下轮',
  'table.col.max': '最高',
  'table.col.nextTitle': '若赢得下一场比赛后的实时积分',
  'table.col.maxTitle': '若夺得本站冠军后的实时积分',
  'table.col.thisWeek': '本周得分',
  'table.col.lastWeek': '上周赛果',
  'table.col.lastWeekTitle': '上周已完赛赛事成绩及官方排名与积分变化',
  'table.lastWeekShort': '上周',
  'table.ptsUnit': '分',
  'table.col.officialPts': '官方积分',
  'table.col.points': '积分',
  'table.col.racePoints': '总决赛积分',
  'table.col.tournaments': '参赛站数',
  'table.col.ptsChange': '积分变化',
  'table.col.gapToLeader': '距榜首分差',
  'table.col.titles2026': '2027 冠军',
  'table.col.finals': '决赛',
  'table.col.semis': '四强',
  'table.col.actions': '操作',
  'table.nextRoundTooltip': '若赢得下一场（{round}）',
  'table.winTitleTooltip': '若夺得本站冠军',
  'table.notApplicableAria': '不适用',
  'table.placesUpSr': '位上升',
  'table.placesDownSr': '位下降',
  'table.unchangedSr': '排名不变',
  'table.qualified': '已入围',
  'table.qualifiedSeed': '入围 · #{seed}',
  'table.contender': '竞争中',
  'table.careerHigh': '生涯新高',
  'table.peakShort': '新高',
  'table.defendingPts': '-{points} 扣分',
  'table.netPlus': '净 +{points}',
  'table.netMinus': '净 {points}',
  'table.outsideTop10': '未进前十站',
  'table.titleSingular': '冠',
  'table.titlePlural': '冠',
  'table.raceFinalsSemis': '{finals}决 · {semis}四强',
  'table.raceEventsPlayed': '{count} 站',
  'table.removeWatchlistAria': '将 {name} 移出关注列表',
  'table.addWatchlistAria': '将 {name} 加入关注列表',
  'table.removeCompareAria': '将 {name} 移出对比',
  'table.addCompareAria': '选择 {name} 进行交手对比',
  'table.paginationAria': '排名分页',
  'table.prev': '上一页',
  'table.next': '下一页',
  'table.page': '第',
  'table.firstPageAria': '第一页',
  'table.prevPageAria': '上一页',
  'table.nextPageAria': '下一页',
  'table.lastPageAria': '最后一页',
  'table.mobileRange': '第 {start}-{end} 条，共 {total} 条',
  'table.showingPrefix': '显示第',
  'table.showingRange': '{start} - {end}',
  'table.showingOf': '条，共',
  'table.matchesScope': ' 条匹配结果（前 {scope} 范围）',
  'table.rankedEntries': ' 条上榜记录',
  'table.bwfOfficialLink': 'BWF 官方世界排名页面',
  'table.bwfOfficialRaceLink': 'BWF 官方 2027 总决赛积分页面',

  // PlayerDossierDrawer
  'dossier.rank': '排名 #{rank}',
  'dossier.closeAria': '关闭选手档案',
  'dossier.inWatchlist': '已关注',
  'dossier.addWatchlist': '加入关注',
  'dossier.headToHead': '交手对比',
  'dossier.compareHeadToHead': '交手记录对比',
  'dossier.rankingPoints': '排名积分',
  'dossier.weeklyMove': '本周涨跌',
  'dossier.careerPeak': '生涯最高',
  'dossier.gapTo1': '距第 1 名：',
  'dossier.gapPts': '-{points} 分',
  'dossier.currentLeader': '当前榜首',
  'dossier.nextSpot': '距前一名 (#{rank})：',
  'dossier.ptsBehind': '落后 {name} {points} 分',
  'dossier.liveBreakdownAria': '实时积分构成',
  'dossier.liveBreakdownTitle': '实时积分构成',
  'dossier.bestOf52': '52 周取最高 {slots} 站',
  'dossier.playedCount': ' · 共参赛 {count} 站',
  'dossier.official': '官方积分',
  'dossier.thisWeek': '本周净增减',
  'dossier.liveTotal': '实时总分',
  'dossier.nextWin': '下轮（赢{round}）',
  'dossier.nextWinGeneric': '赢下轮后',
  'dossier.maxTitle': '最高（夺冠）',
  'dossier.reconciliationNote': 'BWF 赛事奖金档位与 V5/V6 积分微调',
  'dossier.removedFromTop10': '本周移出有效前十站',
  'dossier.liveProjectedTotal': '实时预测总积分',
  'dossier.ptsValue': '{points} 分',
  'dossier.showOutside': '展开其余 {count} 站 52 周内未计入前十的赛事',
  'dossier.hideOutside': '收起其余 {count} 站 52 周内未计入前十的赛事',
  'dossier.tournamentSingular': '站',
  'dossier.tournamentPlural': '站',
  'dossier.profileSectionAria': '选手资料与 2026 赛季战绩',
  'dossier.profileTitle': '选手资料与 2026 BWF 世界巡回赛战绩',
  'dossier.peakLabel': '生涯最高：',
  'dossier.retry': '重试',
  'dossier.bio': '简介',
  'dossier.tourSummary': '巡回赛概览：',
  'dossier.playingStyle': '技术特点：',
  'dossier.recentFinishes': '2026 BWF 世界巡回赛战绩',
  'dossier.closestRivals': '相近排名对手',
  'dossier.verifiedSources': '参考来源',
  'dossier.loadError': '无法加载选手近期赛事表现。',
  'dossier.loadHttpError': '加载选手实时档案失败（HTTP {status}）。',

  // WatchlistView
  'watchlist.emptyTitle': '关注列表为空',
  'watchlist.emptyDesc':
    '在实时排名中点亮星标即可关注任意单打选手或双打组合，一站式追踪排名、每周走势和积分变化。',
  'watchlist.browseStandings': '浏览实时排名',
  'watchlist.sectionAria': '已保存的关注列表',
  'watchlist.title': '已关注选手与组合',
  'watchlist.subtitle':
    '数据保存在本地，覆盖 BWF 五个单项。点击任意条目即可跳转至对应单项排名。',
  'watchlist.filterAria': '按单项筛选关注列表',
  'watchlist.all': '全部',
  'watchlist.trackedCount': '已关注 {count} 项',
  'watchlist.entrySingular': '项',
  'watchlist.entryPlural': '项',
  'watchlist.tableCaption': '跨 BWF 单项的已保存关注条目',
  'watchlist.col.discipline': '单项',
  'watchlist.col.rank': '排名',
  'watchlist.col.move': '涨跌',
  'watchlist.col.playerOrPair': '选手 / 组合',
  'watchlist.col.nation': '协会',
  'watchlist.col.points': '积分',
  'watchlist.col.lastSynced': '上次同步',
  'watchlist.col.actions': '操作',
  'watchlist.openDisciplineAria': '打开{discipline}排名',

  // HeadToHeadView
  'h2h.sectionAria': '交手记录对比',
  'h2h.shuttleAlt': '羽毛球边线旁的比赛用鹅毛球特写',
  'h2h.selectTwo': '选择两位选手进行对比',
  'h2h.subtitle': '交手记录对比 · {discipline}',
  'h2h.disciplineAria': '对比单项',
  'h2h.loadingStandings': '正在加载{discipline}排名以填充对比选项...',
  'h2h.competitorA': '选手 A',
  'h2h.competitorB': '选手 B',
  'h2h.swapAria': '互换两位选手',
  'h2h.rankMeta': '排名 #{rank}',
  'h2h.peakMeta': ' · 最高 #{rank}',
  'h2h.metric.points': 'BWF 排名积分',
  'h2h.metric.titles': '2026 世界巡回赛冠军数',
  'h2h.metric.deepRuns': '2026 四强及以上次数',
  'h2h.peakDate': '最高排名日期：',
  'h2h.matchupOverview': '对阵概览',
  'h2h.reload': '重新加载',
  'h2h.snapshot': '交手战绩速览',
  'h2h.recentEncounters': '近期巡回赛交手',
  'h2h.winner': '胜者：{name}',
  'h2h.sources': '数据来源',
  'h2h.fetchError': '无法获取交手记录。',

  // Time helpers
  'time.justNow': '刚刚',
  'time.minutesAgo': '{n}分钟前',
  'time.hoursAgo': '{n}小时前',
  'time.weekOfYear': '{year}年第{week}周',
};

const MS_MY_DICT: Record<TranslationKey, string> = {
  // Global & Accessibility
  'app.skipToMain': 'Langkau ke kandungan utama',
  'app.quickDisciplineSwitcher': 'Penukar pantas acara BWF',
  'app.calculatingLiveStandings': 'Mengira Kedudukan Langsung',
  'app.latestBwfUpdate': 'Kemas Kini Terkini BWF',
  'app.docTitle.watchlist': 'Senarai Pantauan | ShuttleRank',
  'app.docTitle.compare': 'Rekod Pertemuan {discipline} | ShuttleRank',
  'app.docTitle.rankings': '{mode} {discipline} | ShuttleRank',
  'app.modeSuffix.live': 'Ranking Langsung',
  'app.modeSuffix.world': 'Ranking Rasmi',
  'app.modeSuffix.race': 'Perlumbaan Jelajah Dunia',

  // Theme & Language Selectors
  'theme.ariaLabel': 'Tema warna',
  'theme.system': 'Sistem',
  'theme.light': 'Cerah',
  'theme.dark': 'Gelap',
  'lang.ariaLabel': 'Bahasa paparan',

  // Sidebar
  'sidebar.closeMenu': 'Tutup menu navigasi',
  'sidebar.navMenuAria': 'Menu navigasi',
  'sidebar.disciplines': 'Acara BWF',
  'sidebar.disciplinesAria': 'Acara BWF',
  'sidebar.analysis': 'Analisis',
  'sidebar.analysisAria': 'Paparan analisis',
  'sidebar.liveStandings': 'Ranking langsung',
  'sidebar.headToHead': 'Rekod pertemuan',
  'sidebar.watchlist': 'Senarai pantauan',
  'sidebar.liveFeed': 'Suapan langsung BWF',
  'sidebar.syncing': 'Menyegerak',

  // TopBar
  'topbar.watchlist': 'Senarai pantauan',
  'topbar.headToHead': 'Rekod pertemuan',
  'topbar.headToHeadShort': 'Pertemuan ({code})',
  'topbar.liveCalculated': 'Ranking langsung',
  'topbar.officialBwf': 'Ranking rasmi BWF',
  'topbar.worldTourRace': 'Perlumbaan Jelajah Dunia',
  'topbar.savedPlayers': 'Pemain disimpan',
  'topbar.openMenu': 'Buka menu navigasi',
  'topbar.breadcrumbAria': 'Navigasi jejak',
  'topbar.syncingLiveData': 'Menyegerak data langsung',
  'topbar.refreshLiveData': 'Muat semula data',
  'topbar.syncing': 'Menyegerak...',

  // MobileBottomNav
  'mobileNav.ariaLabel': 'Navigasi utama mudah alih',
  'mobileNav.standings': 'Kedudukan',
  'mobileNav.headToHead': 'Pertemuan',
  'mobileNav.watchlist': 'Pantauan',

  // UpdateNotifierBanner
  'update.available': 'ShuttleRank v{version} kini tersedia',
  'update.current': '(semasa: v{version})',
  'update.download': 'Muat turun kemas kini',
  'update.dismissAria': 'Tutup pemberitahuan kemas kini',

  // LeaderHero
  'hero.sectionAria': 'Ringkasan pendahulu acara',
  'hero.arenaAlt': 'Gelanggang badminton kejohanan dengan pemain beraksi di jaring',
  'hero.mode.live': 'Jangkaan langsung #1',
  'hero.mode.world': 'No. 1 Dunia',
  'hero.mode.race': 'Pendahulu Jelajah Dunia 2027 #1',
  'hero.leadMargin': '+{points} mata mendahului #2',
  'hero.raceRecord': '{count} kejohanan disertai',
  'hero.rankedCount': '{count} dalam ranking',
  'hero.careerPeak': 'Tertinggi kerjaya #{rank} ({date})',
  'hero.fallbackTitle': 'Ranking {discipline}',
  'hero.raceFallbackTitle': 'Perlumbaan ke Akhir Jelajah Dunia BWF {year}',
  'hero.pointsLabel.live': 'Jangkaan mata langsung',
  'hero.pointsLabel.official': 'Mata ranking rasmi',
  'hero.pointsLabel.race': 'Mata rasmi Perlumbaan 2027',
  'hero.pointsLabel.titles': 'Kejuaraan Jelajah Dunia 2027',
  'hero.inspectDossier': 'Lihat profil',
  'hero.stat1.live': 'Aktif minggu ini',
  'hero.stat1.world': 'Jumlah pemain ranking',
  'hero.stat1.race': 'Slot Akhir 2027',
  'hero.stat1.liveSub': 'Merentasi {count} kejohanan bergred',
  'hero.stat1.worldSub': 'Penyertaan rasmi {code}',
  'hero.stat1.raceSub': '8 Teratas layak · maks 2/negara',
  'hero.stat2.points': 'Had 10 teratas',
  'hero.stat2.race': 'Had 8 Teratas Akhir',
  'hero.stat2.pointsFallback': 'Had minimum 10 teratas',
  'hero.stat2.raceMeta': '{titles} juara · {finals} akhir',
  'hero.stat2.raceFallback': 'Menunggu mata Perlumbaan 2027',
  'hero.stat3.live': 'Lonjakan langsung tertinggi',
  'hero.stat3.world': 'Lonjakan tertinggi',
  'hero.stat3.race': 'Lonjakan tertinggi Perlumbaan',
  'hero.stat3.climberMeta': '+{spots} anak tangga · Kini #{rank}',
  'hero.stat3.racePoolSub': 'Penyertaan rasmi Perlumbaan {code}',
  'hero.stat3.careerHighSub': 'Pemain di kedudukan tertinggi kerjaya',
  'hero.stat4.title': 'Negara teratas (50 Teratas)',
  'hero.stat4.countMeta': '{count} dalam 50 Teratas ({code})',
  'hero.stat4.awaiting': 'Menunggu jadual Perlumbaan 2027',

  // CurrentWeekTournaments
  'week.sectionAria': 'Kejohanan BWF minggu semasa',
  'week.mobileTitle': 'Minggu semasa · {week}',
  'week.mobileMeta': '{events} kejohanan bergred · {matches} perlawanan langsung',
  'week.hide': 'Sembunyi',
  'week.events': 'Kejohanan',
  'week.eventsCount': 'Kejohanan ({count})',
  'week.desktopTitle': 'Minggu kejohanan semasa',
  'week.desktopMeta': 'Isn {start} hingga Ahd {end} · {events} kejohanan senior bergred · {matches} perlawanan langsung dikira',
  'week.bwfCalendar': 'Kalendar BWF {year}',
  'week.bwfSpecPdf': 'PDF spesifikasi BWF',
  'week.calendarShort': 'Kalendar',
  'week.bwfSpecShort': 'Spesifikasi BWF',
  'week.pointsTable': 'Jadual mata',
  'week.pointsTitle': 'Agihan mata rasmi BWF',
  'week.pointsSubtitle': 'Tempoh bergilir 52 minggu · 10 kejohanan terbaik dikira',
  'week.pointsMatrixAria': 'Matriks agihan mata BWF',
  'week.pointsCaption': 'Mata rasmi BWF mengikut gred kejohanan dan pusingan',
  'week.gradeAndLevel': 'Gred dan tahap BWF',
  'week.noEvents': 'Tiada kejohanan senior bergred BWF dijadualkan pada {week}.',
  'week.dateRange': '{start} hingga {end}',
  'week.matchesParsed': '{count} perlawanan direkodkan',
  'week.wfSf': 'J / NJ / SA:',
  'week.liveResults': 'Keputusan langsung',
  'week.bwfPage': 'Laman BWF',
  'week.col.winner': 'Juara',
  'week.col.finalist': 'Naib Juara',
  'week.col.sf': '3-4 (SA)',
  'week.col.qf': '5-8 (SK)',

  // RankingsTable
  'table.sectionAria': 'Jadual ranking langsung',
  'table.statusAnnouncement': 'Memaparkan {start} hingga {end} daripada {total} {mode} {discipline}, diisih mengikut {sortField} {sortDir}.',
  'table.caption': '{mode} {discipline}, memaparkan {start} hingga {end} daripada {total} penyertaan',
  'table.sortAsc': 'menaik',
  'table.sortDesc': 'menurun',
  'table.modeDisplay.live': 'ranking langsung',
  'table.modeDisplay.world': 'ranking dunia rasmi',
  'table.modeDisplay.race': 'Perlumbaan ke Akhir Jelajah Dunia BWF 2027',
  'table.classificationAria': 'Klasifikasi ranking',
  'table.tab.mobile.live': 'Langsung',
  'table.tab.mobile.world': 'Rasmi',
  'table.tab.mobile.race': 'Jelajah 2027',
  'table.tab.desktop.live': 'Ranking langsung',
  'table.tab.desktop.world': 'Dunia rasmi',
  'table.tab.desktop.race': 'Jelajah Dunia 2027',
  'table.searchPlaceholder.live': 'Cari pemain, negara atau kejohanan...',
  'table.searchPlaceholder.other': 'Cari pemain atau negara...',
  'table.searchAria': 'Cari pemain, beregu atau negara',
  'table.clearSearchAria': 'Kosongkan carian',
  'table.activeShort': 'Aktif',
  'table.activeThisWeek': 'Aktif minggu ini',
  'table.filterNationAria': 'Tapis mengikut negara',
  'table.allNations': 'Semua negara',
  'table.sortByAria': 'Isih ranking mengikut',
  'table.sort.rank': 'Isih: Ranking',
  'table.sort.move': 'Isih: Perubahan',
  'table.sort.points': 'Isih: Mata',
  'table.sort.next': 'Isih: Seterusnya',
  'table.sort.max': 'Isih: Maks',
  'table.sort.week': 'Isih: Minggu',
  'table.sort.delta': 'Isih: Beza',
  'table.sort.titles': 'Isih: Juara',
  'table.sort.name': 'Isih: Nama',
  'table.rows': 'Baris',
  'table.rowsPerPageAria': 'Baris setiap halaman',
  'table.perPage': '{size} / halaman',
  'table.compareSelected': 'Banding pilihan (2)',
  'table.errorTitle': 'Gagal memuatkan kedudukan langsung BWF',
  'table.retrySync': 'Cuba segerak semula',
  'table.emptyTitle': 'Tiada pemain sepadan dengan penapis anda',
  'table.emptySubtitle': 'Cuba kosongkan carian atau tukar semula kepada semua negara.',
  'table.raceAwaitingTitle': 'Perlumbaan ke Akhir Jelajah Dunia BWF {year} belum bermula',
  'table.raceAwaitingSubtitle':
    'Perlumbaan Jelajah Dunia 2026 telah tamat. Kedudukan rasmi Perlumbaan ke Akhir HSBC {year} akan dipaparkan secara automatik sebaik sahaja BWF menerbitkan kemas kini ranking Jelajah Dunia {year} yang pertama.',
  'table.clearFilters': 'Kosongkan penapis',
  'table.sortableAria': 'Boleh diisih',
  'table.col.liveRank': 'Ranking langsung',
  'table.col.rank': 'Ranking',
  'table.col.liveMove': 'Perubahan',
  'table.col.move': 'Perubahan',
  'table.col.finalsStatus': 'Status Akhir',
  'table.col.playerOrPair': 'Pemain atau beregu',
  'table.col.nation': 'Negara',
  'table.col.livePoints': 'Mata langsung',
  'table.col.next': 'Seterusnya',
  'table.col.max': 'Maks',
  'table.col.nextTitle': 'Mata ranking langsung jika memenangi perlawanan seterusnya',
  'table.col.maxTitle': 'Mata ranking langsung jika menjuarai kejohanan semasa',
  'table.col.thisWeek': 'Minggu ini',
  'table.col.lastWeek': 'Minggu lalu',
  'table.col.lastWeekTitle':
    'Keputusan kejohanan tamat minggu lalu serta perubahan ranking dan mata rasmi',
  'table.lastWeekShort': 'Mgg lalu',
  'table.ptsUnit': 'mata',
  'table.col.officialPts': 'Mata rasmi',
  'table.col.points': 'Mata',
  'table.col.racePoints': 'Mata perlumbaan',
  'table.col.tournaments': 'Kejohanan',
  'table.col.ptsChange': 'Beza mata',
  'table.col.gapToLeader': 'Beza ke #1',
  'table.col.titles2026': 'Juara 2027',
  'table.col.finals': 'Akhir',
  'table.col.semis': 'Separuh Akhir',
  'table.col.actions': 'Tindakan',
  'table.nextRoundTooltip': 'Jika menang perlawanan seterusnya ({round})',
  'table.winTitleTooltip': 'Jika menjuarai kejohanan semasa',
  'table.notApplicableAria': 'Tidak berkenaan',
  'table.placesUpSr': 'anak tangga naik',
  'table.placesDownSr': 'anak tangga turun',
  'table.unchangedSr': 'kekal',
  'table.qualified': 'Layak',
  'table.qualifiedSeed': 'Layak · #{seed}',
  'table.contender': 'Pencabar',
  'table.careerHigh': 'Tertinggi kerjaya',
  'table.peakShort': 'Tertinggi',
  'table.defendingPts': '-{points} luput',
  'table.netPlus': 'bersih +{points}',
  'table.netMinus': 'bersih {points}',
  'table.outsideTop10': 'di luar 10 terbaik',
  'table.titleSingular': 'juara',
  'table.titlePlural': 'juara',
  'table.raceFinalsSemis': '{finals}A · {semis}SA',
  'table.raceEventsPlayed': '{count} kejohanan',
  'table.removeWatchlistAria': 'Buang {name} daripada senarai pantauan',
  'table.addWatchlistAria': 'Tambah {name} ke senarai pantauan',
  'table.removeCompareAria': 'Buang {name} daripada perbandingan',
  'table.addCompareAria': 'Pilih {name} untuk perbandingan rekod pertemuan',
  'table.paginationAria': 'Penomboran halaman ranking',
  'table.prev': 'Sebelum',
  'table.next': 'Seterus',
  'table.page': 'Halaman',
  'table.firstPageAria': 'Halaman pertama',
  'table.prevPageAria': 'Halaman sebelumnya',
  'table.nextPageAria': 'Halaman seterusnya',
  'table.lastPageAria': 'Halaman terakhir',
  'table.mobileRange': '{start} hingga {end} daripada {total}',
  'table.showingPrefix': 'Memaparkan',
  'table.showingRange': '{start} hingga {end}',
  'table.showingOf': 'daripada',
  'table.matchesScope': ' padanan (skop {scope} Teratas)',
  'table.rankedEntries': ' pemain dalam ranking',
  'table.bwfOfficialLink': 'Ranking dunia rasmi BWF',
  'table.bwfOfficialRaceLink': 'Perlumbaan ke Akhir HSBC BWF 2027 rasmi',

  // PlayerDossierDrawer
  'dossier.rank': 'Ranking #{rank}',
  'dossier.closeAria': 'Tutup profil pemain',
  'dossier.inWatchlist': 'Dalam pantauan',
  'dossier.addWatchlist': 'Tambah pantauan',
  'dossier.headToHead': 'Pertemuan',
  'dossier.compareHeadToHead': 'Banding rekod pertemuan',
  'dossier.rankingPoints': 'Mata ranking',
  'dossier.weeklyMove': 'Perubahan minggu',
  'dossier.careerPeak': 'Tertinggi kerjaya',
  'dossier.gapTo1': 'Beza ke #1: ',
  'dossier.gapPts': '-{points} mata',
  'dossier.currentLeader': 'Pendahulu semasa',
  'dossier.nextSpot': 'Tangga seterusnya (#{rank}): ',
  'dossier.ptsBehind': '{points} mata di belakang {name}',
  'dossier.liveBreakdownAria': 'Pecahan mata langsung',
  'dossier.liveBreakdownTitle': 'Pecahan mata langsung',
  'dossier.bestOf52': '{slots} terbaik drp 52 mgg',
  'dossier.playedCount': ' · {count} disertai',
  'dossier.official': 'Rasmi',
  'dossier.thisWeek': 'Minggu ini',
  'dossier.liveTotal': 'Jumlah langsung',
  'dossier.nextWin': 'Seterusnya (Menang {round})',
  'dossier.nextWinGeneric': 'Menang pusingan seterusnya',
  'dossier.maxTitle': 'Maks (Juara)',
  'dossier.reconciliationNote': 'Pelarasan peringkat hadiah BWF dan V5/V6',
  'dossier.removedFromTop10': 'Dikeluarkan daripada 10 Terbaik minggu ini',
  'dossier.liveProjectedTotal': 'Jumlah jangkaan langsung',
  'dossier.ptsValue': '{points} mata',
  'dossier.showOutside': 'Papar {count} lagi kejohanan 52 minggu di luar 10 Terbaik',
  'dossier.hideOutside': 'Sembunyi {count} lagi kejohanan 52 minggu di luar 10 Terbaik',
  'dossier.tournamentSingular': 'kejohanan',
  'dossier.tournamentPlural': 'kejohanan',
  'dossier.profileSectionAria': 'Profil atlet dan keputusan jelajah 2026',
  'dossier.profileTitle': 'Profil atlet & keputusan Jelajah Dunia BWF 2026',
  'dossier.peakLabel': 'Tertinggi:',
  'dossier.retry': 'Cuba lagi',
  'dossier.bio': 'Bio',
  'dossier.tourSummary': 'Ringkasan jelajah: ',
  'dossier.playingStyle': 'Gaya permainan: ',
  'dossier.recentFinishes': 'Pencapaian Jelajah Dunia BWF 2026',
  'dossier.closestRivals': 'Pesaing ranking terdekat',
  'dossier.verifiedSources': 'Sumber disahkan',
  'dossier.loadError': 'Gagal memuatkan prestasi kejohanan pemain.',
  'dossier.loadHttpError': 'Gagal memuatkan profil langsung pemain (HTTP {status}).',

  // WatchlistView
  'watchlist.emptyTitle': 'Senarai pantauan anda kosong',
  'watchlist.emptyDesc':
    'Tandakan bintang pada mana-mana pemain atau beregu dalam ranking langsung untuk memantau kedudukan, perubahan mingguan, dan jumlah mata di satu tempat.',
  'watchlist.browseStandings': 'Lihat ranking langsung',
  'watchlist.sectionAria': 'Senarai pantauan disimpan',
  'watchlist.title': 'Pemain dan beregu dipantau',
  'watchlist.subtitle':
    'Disimpan secara setempat merentasi lima acara BWF. Pilih mana-mana pemain untuk membuka ranking acaranya.',
  'watchlist.filterAria': 'Tapis senarai pantauan mengikut acara',
  'watchlist.all': 'Semua',
  'watchlist.trackedCount': '{count} dipantau',
  'watchlist.entrySingular': 'pemain',
  'watchlist.entryPlural': 'pemain',
  'watchlist.tableCaption': 'Senarai pantauan disimpan merentasi acara BWF',
  'watchlist.col.discipline': 'Acara',
  'watchlist.col.rank': 'Ranking',
  'watchlist.col.move': 'Perubahan',
  'watchlist.col.playerOrPair': 'Pemain atau beregu',
  'watchlist.col.nation': 'Negara',
  'watchlist.col.points': 'Mata',
  'watchlist.col.lastSynced': 'Segerak terakhir',
  'watchlist.col.actions': 'Tindakan',
  'watchlist.openDisciplineAria': 'Buka ranking {discipline}',

  // HeadToHeadView
  'h2h.sectionAria': 'Perbandingan rekod pertemuan',
  'h2h.shuttleAlt': 'Bulu tangkis kejohanan berhampiran garisan gelanggang badminton',
  'h2h.selectTwo': 'Pilih dua pesaing untuk dibandingkan',
  'h2h.subtitle': 'Perbandingan rekod pertemuan · {discipline}',
  'h2h.disciplineAria': 'Acara perbandingan',
  'h2h.loadingStandings': 'Memuatkan ranking {discipline} untuk mengisi pilihan perbandingan...',
  'h2h.competitorA': 'Pesaing A',
  'h2h.competitorB': 'Pesaing B',
  'h2h.swapAria': 'Tukar kedudukan pesaing',
  'h2h.rankMeta': 'Ranking #{rank}',
  'h2h.peakMeta': ' · Tertinggi #{rank}',
  'h2h.metric.points': 'Mata ranking BWF',
  'h2h.metric.titles': 'Kejuaraan Jelajah Dunia 2026',
  'h2h.metric.deepRuns': 'Pencapaian separuh akhir+ 2026',
  'h2h.peakDate': 'Tarikh tertinggi: ',
  'h2h.matchupOverview': 'Ringkasan pertemuan',
  'h2h.reload': 'Muat semula',
  'h2h.snapshot': 'Ringkasan rekod pertemuan',
  'h2h.recentEncounters': 'Pertemuan jelajah terkini',
  'h2h.winner': 'Pemenang: {name}',
  'h2h.sources': 'Sumber',
  'h2h.fetchError': 'Gagal mendapatkan rekod pertemuan.',

  // Time helpers
  'time.justNow': 'Baru sahaja',
  'time.minutesAgo': '{n}m lalu',
  'time.hoursAgo': '{n}j lalu',
  'time.weekOfYear': 'Mgg {week}, {year}',
};

const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = {
  en: EN_DICT,
  'zh-CN': ZH_CN_DICT,
  'ms-MY': MS_MY_DICT,
};

function isValidLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'zh-CN' || value === 'ms-MY';
}

function detectInitialLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isValidLocale(stored)) return stored;
  } catch {
    // Ignore storage read errors
  }

  if (typeof navigator !== 'undefined' && navigator.language) {
    const lang = navigator.language.toLowerCase();
    if (lang.startsWith('zh')) return 'zh-CN';
    if (lang.startsWith('ms')) return 'ms-MY';
  }
  return 'en';
}

function applyLocaleToDocument(locale: Locale) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;
}

function interpolate(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = params[key];
    return value === undefined || value === null ? '' : String(value);
  });
}

const displayNamesCache = new Map<string, Intl.DisplayNames | null>();

function getRegionDisplayNames(locale: Locale): Intl.DisplayNames | null {
  const intlLocale = locale === 'zh-CN' ? 'zh-Hans' : locale;
  if (displayNamesCache.has(intlLocale)) {
    return displayNamesCache.get(intlLocale) ?? null;
  }
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const dn = new Intl.DisplayNames([intlLocale], { type: 'region' });
      displayNamesCache.set(intlLocale, dn);
      return dn;
    }
  } catch {
    // Fallback cleanly
  }
  displayNamesCache.set(intlLocale, null);
  return null;
}

export interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  getDisciplineLabel: (code: DisciplineCode) => string;
  getCountryName: (code: string, fallback?: string) => string;
  formatPeakDate: (isoDate: string | null) => string;
  formatRelativeTime: (isoTimestamp: string) => string;
  translateTournamentStatus: (status: string) => string;
  translateRoundLabel: (round: string) => string;
  translateBreakdownNote: (note: string) => string;
  translateWeekLabel: (weekLabel: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const initial = detectInitialLocale();
    applyLocaleToDocument(initial);
    return initial;
  });

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    applyLocaleToDocument(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  useEffect(() => {
    applyLocaleToDocument(locale);
  }, [locale]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === LOCALE_STORAGE_KEY && isValidLocale(event.newValue)) {
        setLocaleState(event.newValue);
        applyLocaleToDocument(event.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => {
      const dict = DICTIONARIES[locale] ?? EN_DICT;
      const raw = dict[key] ?? EN_DICT[key] ?? key;
      return interpolate(raw, params);
    },
    [locale],
  );

  const getDisciplineLabel = useCallback(
    (code: DisciplineCode) => DISCIPLINE_LABELS[locale]?.[code] ?? DISCIPLINE_LABELS.en[code] ?? code,
    [locale],
  );

  const getCountryName = useCallback(
    (code: string, fallback?: string) => {
      const normalized = code.trim().toUpperCase();
      if (locale === 'en') {
        return getCountryDisplayName(normalized, fallback);
      }
      const override = COUNTRY_OVERRIDES[locale][normalized];
      if (override) return override;

      const flagIso = getCountryFlagCode(normalized, fallback);
      if (flagIso && /^[a-z]{2}$/.test(flagIso)) {
        const dn = getRegionDisplayNames(locale);
        const localized = dn?.of(flagIso.toUpperCase());
        if (localized && localized !== flagIso.toUpperCase()) {
          return localized;
        }
      }
      return getCountryDisplayName(normalized, fallback);
    },
    [locale],
  );

  const formatPeakDate = useCallback(
    (isoDate: string | null) => {
      if (!isoDate) return '';
      const trimmed = isoDate.trim();
      const weekMatch = /^(\d{4})\s*\/\s*(\d{1,2})$/.exec(trimmed);
      if (weekMatch) {
        return t('time.weekOfYear', {
          week: Number(weekMatch[2]),
          year: weekMatch[1],
        });
      }
      const parsed = new Date(`${trimmed}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime())) return trimmed;
      const intlLocale = locale === 'zh-CN' ? 'zh-CN' : locale === 'ms-MY' ? 'ms-MY' : 'en-US';
      return parsed.toLocaleDateString(intlLocale, {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
    },
    [locale, t],
  );

  const formatRelativeTime = useCallback(
    (isoTimestamp: string) => {
      const date = new Date(isoTimestamp);
      if (Number.isNaN(date.getTime())) {
        return t('time.justNow');
      }
      const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
      if (diffSeconds < 45) return t('time.justNow');
      const diffMinutes = Math.floor(diffSeconds / 60);
      if (diffMinutes < 60) return t('time.minutesAgo', { n: diffMinutes });
      const diffHours = Math.floor(diffMinutes / 60);
      if (diffHours < 24) return t('time.hoursAgo', { n: diffHours });
      const intlLocale = locale === 'zh-CN' ? 'zh-CN' : locale === 'ms-MY' ? 'ms-MY' : 'en-US';
      return date.toLocaleDateString(intlLocale, { month: 'short', day: 'numeric' });
    },
    [locale, t],
  );

  const translateTournamentStatus = useCallback(
    (status: string) => {
      if (locale === 'en') return status;
      const key = status.trim().toLowerCase();
      if (locale === 'zh-CN') {
        if (key === 'completed') return '已完赛';
        if (key === 'finals day') return '决赛日';
        if (key === 'in progress') return '进行中';
        if (key === 'upcoming') return '即将开始';
        return status;
      }
      if (key === 'completed') return 'Tamat';
      if (key === 'finals day') return 'Hari Akhir';
      if (key === 'in progress') return 'Sedang Berlangsung';
      if (key === 'upcoming') return 'Akan Datang';
      return status;
    },
    [locale],
  );

  const translateRoundLabel = useCallback(
    (round: string) => {
      if (locale === 'en' || !round) return round;
      const trimmed = round.trim();
      const lower = trimmed.toLowerCase();

      const mapSimpleRound = (raw: string, targetLocale: 'zh-CN' | 'ms-MY'): string | null => {
        const l = raw.trim().toLowerCase();
        if (targetLocale === 'zh-CN') {
          if (l === 'winner' || l === 'champion' || l === 'w') return '冠军';
          if (l === 'final' || l === 'f') return '决赛';
          if (l === 'runner-up' || l === 'finalist' || l === 'finalist (min. ru)') return '亚军';
          if (l === 'semifinalist' || l === 'semi-finalist' || l === 'sf' || l === '3-4 (sf)' || l === 'sf (3–4)' || l === '3/4') return '四强';
          if (l === 'quarterfinalist' || l === 'quarter-finalist' || l === 'qf' || l === '5-8 (qf)' || l === 'qf (5–8)' || l === '5/8') return '八强';
          if (l === 'round of 16' || l === 'r16' || l === 'r16 (9–16)' || l === '9/16') return '16强';
          if (l === 'round of 32' || l === 'r32' || l === 'r32 (17–32)' || l === '17/32') return '32强';
          if (l === 'round of 64' || l === 'r64' || l === 'r64 (33–64)' || l === '33/64') return '64强';
          if (l === 'r128' || l === 'r128 / qual.') return '128强 / 资格赛';
          if (l === 'group stage' || l === 'group') return '小组赛';
          if (l === 'group (3rd)') return '小组第3';
          if (l === 'group (4th)') return '小组第4';
          if (l === 'qualifying' || l === 'qualification') return '资格赛';
          if (l === 'withdrew') return '退赛';
          return null;
        }
        if (l === 'winner' || l === 'champion' || l === 'w') return 'Juara';
        if (l === 'final' || l === 'f') return 'Akhir';
        if (l === 'runner-up' || l === 'finalist' || l === 'finalist (min. ru)') return 'Naib Juara';
        if (l === 'semifinalist' || l === 'semi-finalist' || l === 'sf' || l === '3-4 (sf)' || l === 'sf (3–4)' || l === '3/4') return 'Separuh Akhir';
        if (l === 'quarterfinalist' || l === 'quarter-finalist' || l === 'qf' || l === '5-8 (qf)' || l === 'qf (5–8)' || l === '5/8') return 'Suku Akhir';
        if (l === 'round of 16' || l === 'r16' || l === 'r16 (9–16)' || l === '9/16') return 'Pusingan 16';
        if (l === 'round of 32' || l === 'r32' || l === 'r32 (17–32)' || l === '17/32') return 'Pusingan 32';
        if (l === 'round of 64' || l === 'r64' || l === 'r64 (33–64)' || l === '33/64') return 'Pusingan 64';
        if (l === 'r128' || l === 'r128 / qual.') return 'Pusingan 128';
        if (l === 'group stage' || l === 'group') return 'Peringkat Kumpulan';
        if (l === 'group (3rd)') return 'Kumpulan (Ke-3)';
        if (l === 'group (4th)') return 'Kumpulan (Ke-4)';
        if (l === 'qualifying' || l === 'qualification') return 'Kelayakan';
        if (l === 'withdrew') return 'Tarik Diri';
        return null;
      };

      const targetLocale = locale === 'zh-CN' ? 'zh-CN' : 'ms-MY';
      const direct = mapSimpleRound(trimmed, targetLocale);
      if (direct) return direct;

      const scheduledMatch = /^scheduled\s*·\s*(.+)$/i.exec(trimmed);
      if (scheduledMatch) {
        const inner = mapSimpleRound(scheduledMatch[1], targetLocale) ?? scheduledMatch[1].trim();
        return targetLocale === 'zh-CN' ? `待赛 · ${inner}` : `Dijadualkan · ${inner}`;
      }

      const intoMatch = /^into\s+(.+)$/i.exec(trimmed);
      if (intoMatch) {
        const inner = intoMatch[1].trim().toLowerCase();
        if (targetLocale === 'zh-CN') {
          if (inner === 'final' || inner === 'f') return '晋级决赛';
          if (inner === 'sf' || inner === 'semifinals' || inner === 'semi-finals') return '晋级四强';
          if (inner === 'qf' || inner === 'quarterfinals' || inner === 'quarter-finals') return '晋级八强';
          if (inner === 'r16' || inner === 'round of 16') return '晋级16强';
          if (inner === 'r32' || inner === 'round of 32') return '晋级32强';
        } else {
          if (inner === 'final' || inner === 'f') return 'Ke Akhir';
          if (inner === 'sf' || inner === 'semifinals' || inner === 'semi-finals') return 'Ke Separuh Akhir';
          if (inner === 'qf' || inner === 'quarterfinals' || inner === 'quarter-finals') return 'Ke Suku Akhir';
          if (inner === 'r16' || inner === 'round of 16') return 'Ke Pusingan 16';
          if (inner === 'r32' || inner === 'round of 32') return 'Ke Pusingan 32';
        }
      }

      if (lower.startsWith('defending ')) {
        const inner = mapSimpleRound(trimmed.slice(10), targetLocale);
        if (inner) {
          return targetLocale === 'zh-CN' ? `卫冕 ${inner}` : `Mempertahankan ${inner}`;
        }
      }

      return trimmed;
    },
    [locale],
  );

  const translateBreakdownNote = useCallback(
    (note: string) => {
      if (locale === 'en' || !note) return note;
      const trimmed = note.trim();
      const lower = trimmed.toLowerCase();

      if (locale === 'zh-CN') {
        if (lower.includes('52-week expiry')) return '52 周积分到期（BWF 第 2.2 条）';
        if (lower.includes('replaced #10') || lower.includes('displaced')) return '本周被更高积分替换出前十站';
        if (lower.includes('promoted from #11')) return '由第 11 站递补进入前十站';
        if (lower.startsWith('live this week')) return '本周实时赛果 · 计入有效前十站';
        if (lower.includes('outside top 10')) return '未进入有效前十站';
        return trimmed;
      }

      if (lower.includes('52-week expiry')) return 'Tamat tempoh 52 minggu (Klausa 2.2)';
      if (lower.includes('replaced #10') || lower.includes('displaced')) return 'Digantikan daripada 10 Terbaik minggu ini';
      if (lower.includes('promoted from #11')) return 'Dinaikkan daripada #11 ke 10 Terbaik';
      if (lower.startsWith('live this week')) return 'Langsung minggu ini · Dikira dalam 10 Terbaik';
      if (lower.includes('outside top 10')) return 'Di luar 10 Terbaik';
      return trimmed;
    },
    [locale],
  );

  const translateWeekLabel = useCallback(
    (weekLabel: string) => {
      if (locale === 'en' || !weekLabel) return weekLabel;
      const trimmed = weekLabel.trim();
      if (trimmed === 'Calculating Live Standings') {
        return t('app.calculatingLiveStandings');
      }
      if (trimmed === 'Latest BWF Update') {
        return t('app.latestBwfUpdate');
      }
      if (locale === 'zh-CN') {
        return trimmed
          .replace(/^Race to BWF World Tour Finals (\d{4})/i, '$1 BWF 世界巡回赛总决赛积分榜')
          .replace(/^Live\s+Week\s+(\d+)\s*\(([^)]+)\)/i, '实时第 $1 周（$2）')
          .replace(/^Live\s+Week\s+(\d+),?\s*(\d{4})/i, '$2 年实时第 $1 周')
          .replace(/^BWF\s+Week\s+(\d+),?\s*(\d{4})/i, 'BWF $2 年第 $1 周')
          .replace(/^Week\s+(\d+)\s*\(([^)]+)\)/i, '第 $1 周（$2）')
          .replace(/^Week\s+(\d+),?\s*(\d{4})/i, '$2 年第 $1 周');
      }
      return trimmed
        .replace(/^Race to BWF World Tour Finals (\d{4})/i, 'Perlumbaan ke Akhir Jelajah Dunia BWF $1')
        .replace(/^Live\s+Week\s+(\d+)\s*\(([^)]+)\)/i, 'Minggu Langsung $1 ($2)')
        .replace(/^Live\s+Week\s+(\d+),?\s*(\d{4})/i, 'Minggu Langsung $1, $2')
        .replace(/^BWF\s+Week\s+(\d+),?\s*(\d{4})/i, 'Minggu BWF $1, $2')
        .replace(/^Week\s+(\d+)\s*\(([^)]+)\)/i, 'Minggu $1 ($2)')
        .replace(/^Week\s+(\d+),?\s*(\d{4})/i, 'Minggu $1, $2');
    },
    [locale, t],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t,
      getDisciplineLabel,
      getCountryName,
      formatPeakDate,
      formatRelativeTime,
      translateTournamentStatus,
      translateRoundLabel,
      translateBreakdownNote,
      translateWeekLabel,
    }),
    [
      locale,
      setLocale,
      t,
      getDisciplineLabel,
      getCountryName,
      formatPeakDate,
      formatRelativeTime,
      translateTournamentStatus,
      translateRoundLabel,
      translateBreakdownNote,
      translateWeekLabel,
    ],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside an I18nProvider');
  }
  return ctx;
}

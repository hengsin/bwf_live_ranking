/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BWF_2027_SPEC_VERSION,
  BWF_V6_SPEC_VERSION,
  applyCompletedToFloorData,
  buildFloorResultFromExtranetBreakdown,
  buildPlayerLivePointsBreakdown,
  classifyBwfGrade,
  computeLiveProjectionForEntry,
  detectOfficialReleaseFromBreakdownDates,
  detectOfficialReleaseFromExtranet,
  evaluateDisciplineProgress,
  fetchSinglePlayerFloorWithBreakdown,
  getBwfPointsTableRows,
  getBwfSpecMeta,
  getCurrentTournamentWeekWindow,
  getOfficialRankingsAsOfDate,
  getOlympicMedalPoints,
  getPointsForFinish,
  getWtfStagePoints,
  inspectFloorExpiringForWeek,
  isBwf2027RulesEffective,
  getExtranetPlayerFloor,
  ingestExtranetPlayerBreakdown,
  isOfficialPublicationForCurrentWeek,
  isPriorTournamentExpiringThisWeek,
  isProgressAlreadyInOfficialFloor,
  setOfficialRankingsAsOfDate,
  type CurrentWeekTournament,
  type ExpiringResult,
  type ParsedMatch,
  type PlayerFloorResult,
  type PlayerTournamentProgress,
} from '../bwfLiveEngine';
import {
  EXTRANET_RACE_RANK_ID,
  WORLD_TOUR_RACE_SEASON_YEAR,
  clearResolvedRaceCatIds,
  detectRaceSeasonStatus,
  fetchExtranetRaceRankingsForDiscipline,
  getResolvedRaceCatId,
  parseExtranetRankingBreakdownResponse,
  parseExtranetRankingTableResponse,
} from '../bwfExtranet';
import {
  clearExtranetRaceRankingsCache,
  handleCompare,
  handlePlayerProfile,
  handleRankings,
  ingestExtranetRankingsPayload,
} from '../bwfApiCore';

function makeWtfTournament(status: CurrentWeekTournament['status'] = 'Completed'): CurrentWeekTournament {
  return {
    id: 'wtf-2026',
    name: 'BWF World Tour Finals 2026',
    gradeCode: 'G2L1',
    gradeLabel: 'BWF World Tour Finals',
    levelLabel: 'World Tour Finals',
    prizeMoney: 'US$3,000,000',
    winnerPoints: 14000,
    runnerUpPoints: 12000,
    semiPoints: 10000,
    qfPoints: 8900,
    host: 'Hangzhou, China',
    venue: 'Hangzhou Olympic Sports Centre',
    startDate: '2026-12-09',
    endDate: '2026-12-13',
    status,
    sourceUrl: 'https://en.wikipedia.org/wiki/2026_BWF_World_Tour_Finals',
    bwfResultsUrl: 'https://bwfworldtourfinals.bwfbadminton.com/',
    activeDisciplines: ['WD'],
    matchCount: 15,
  };
}

describe('BWF Clause 5.2 — Max 1 Team Event rule (Ong Xin Yee / Carmen Ting regression)', () => {
  const ongExtranetItems = [
    { tournament: 'TotalEnergies BWF Thomas & Uber Cup Finals 2026', date: '2026-05-03', round: 'Team', points: 4993, counted: true },
    { tournament: 'Macau Open 2026', date: '2026-06-21', round: 'SF', points: 4900, counted: true },
    { tournament: 'Indonesia Open 2026', date: '2026-06-07', round: 'R16', points: 4800, counted: true },
    { tournament: 'Badminton Asia Championships 2026', date: '2026-04-12', round: 'R16', points: 4800, counted: true },
    { tournament: 'Kaohsiung Masters 2026', date: '2026-11-15', round: 'RU', points: 4680, counted: true },
    { tournament: 'Odisha Masters 2025', date: '2025-12-14', round: 'RU', points: 4680, counted: true },
    { tournament: 'French Open 2026', date: '2026-10-25', round: 'R16', points: 4320, counted: true },
    { tournament: 'Badminton Asia Team Championships 2026', date: '2026-02-08', round: 'Team', points: 4267, counted: false },
    { tournament: 'BWF World Championships 2026', date: '2026-08-23', round: 'R32', points: 3700, counted: true },
    { tournament: 'Hylo Open 2026', date: '2026-11-01', round: 'R16', points: 3600, counted: true },
    { tournament: 'China Open 2026', date: '2026-07-26', round: 'R32', points: 3000, counted: true },
    { tournament: 'Malaysia Open 2026', date: '2026-01-11', round: 'R32', points: 3000, counted: false },
    { tournament: 'China Masters 2026', date: '2026-09-06', round: 'R32', points: 2660, counted: false },
  ];

  it('skips a 2nd Team Event when replacing an expiring individual tournament (41,793 not 43,060)', () => {
    const floorData = buildFloorResultFromExtranetBreakdown(43473, 21, ongExtranetItems);

    assert.equal(floorData.tenthBestFloor, 3000);
    // 2nd Team Event (4,267) must NOT be treated as #11 while Uber Cup (4,993) is counted
    assert.equal(floorData.eleventhBestFloor, 3000);
    assert.ok(floorData.teamEventNames.some((n) => /uber cup/i.test(n)));
    assert.ok(floorData.teamEventNames.some((n) => /asia team championships/i.test(n)));

    const odishaExpiring: ExpiringResult = {
      competitorName: 'Ong Xin Yee / Carmen Ting',
      normalizedKey: 'ong xin yee / carmen ting',
      tokenKey: 'carmen ong ting xin yee',
      discipline: 'WD',
      tournamentName: '2025 Odisha Masters',
      expiringPoints: 4680,
      lastYearFinish: 'Defending Finalist',
      resultUrl: 'https://en.wikipedia.org/wiki/2025_Odisha_Masters',
    };

    const proj = computeLiveProjectionForEntry(
      {
        id: 'wd-ong-xin-yee-carmen-ting',
        rank: 28,
        name: 'Ong Xin Yee / Carmen Ting',
        countryCode: 'MAS',
        points: 43473,
        tournamentsCount: 21,
        exactTenthBest: floorData.tenthBestFloor,
        exactEleventhBest: floorData.eleventhBestFloor,
        floorData,
        weekStart: '2026-12-07',
        activeTournamentNames: ['Odisha Masters 2026'],
      },
      [],
      [odishaExpiring],
    );

    assert.equal(proj.expiringPoints, 4680);
    assert.equal(proj.projectedDelta, -1680);
    assert.equal(proj.projectedPoints, 41793);

    // Folding into floorData must preserve Badminton Asia Championships (individual, 4,800) in Top 10
    // and keep Badminton Asia Team Championships (4,267) outside Top 10 with zero reconciliation delta.
    const nextFloor = applyCompletedToFloorData(floorData, proj, [], [odishaExpiring], '2026-12-13', 20);
    assert.ok(nextFloor);
    const countedNames = nextFloor.priorTournaments.filter((t) => t.isCounted).map((t) => t.tournament);
    assert.ok(countedNames.includes('Badminton Asia Championships 2026'));
    assert.ok(countedNames.includes('Malaysia Open 2026'));
    assert.ok(!countedNames.includes('Badminton Asia Team Championships 2026'));

    const postProj = computeLiveProjectionForEntry(
      {
        id: 'wd-ong-xin-yee-carmen-ting',
        rank: 29,
        name: 'Ong Xin Yee / Carmen Ting',
        countryCode: 'MAS',
        points: 41793,
        tournamentsCount: 20,
        exactTenthBest: nextFloor.tenthBestFloor,
        exactEleventhBest: nextFloor.eleventhBestFloor,
        floorData: nextFloor,
        weekStart: '2026-12-14',
        activeTournamentNames: [],
      },
      [],
      [],
    );
    const breakdown = buildPlayerLivePointsBreakdown({
      officialPoints: 41793,
      tournamentsCount: 20,
      floorData: nextFloor,
      projection: postProj,
      weekDisplay: 'Mon, Dec 14 – Sun, Dec 20, 2026',
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20',
      activeTournamentNames: [],
    });
    assert.equal(breakdown.livePoints, 41793);
    assert.equal(breakdown.reconciliationDelta, 0);
  });

  it('allows a 2nd Team Event to promote when the counted Team Event itself expires', () => {
    const itemsWithExpiringTeam = [
      { tournament: 'Sudirman Cup 2025', date: '2025-05-04', round: 'Team', points: 6000, counted: true },
      { tournament: 'Badminton Asia Team Championships 2026', date: '2026-02-08', round: 'Team', points: 4267, counted: false },
      { tournament: 'Event 1', date: '2026-03-01', round: 'QF', points: 5000, counted: true },
      { tournament: 'Event 2', date: '2026-03-08', round: 'QF', points: 5000, counted: true },
      { tournament: 'Event 3', date: '2026-03-15', round: 'QF', points: 5000, counted: true },
      { tournament: 'Event 4', date: '2026-03-22', round: 'QF', points: 5000, counted: true },
      { tournament: 'Event 5', date: '2026-03-29', round: 'QF', points: 5000, counted: true },
      { tournament: 'Event 6', date: '2026-04-05', round: 'QF', points: 5000, counted: true },
      { tournament: 'Event 7', date: '2026-04-12', round: 'QF', points: 5000, counted: true },
      { tournament: 'Event 8', date: '2026-04-19', round: 'QF', points: 5000, counted: true },
      { tournament: 'Event 9', date: '2026-04-26', round: 'QF', points: 4000, counted: true },
      { tournament: 'Event 10', date: '2026-01-11', round: 'R32', points: 3000, counted: false },
    ];
    const floorData = buildFloorResultFromExtranetBreakdown(50000, 12, itemsWithExpiringTeam);
    const expiry = inspectFloorExpiringForWeek(floorData, '2026-04-27', undefined, ['Sudirman Cup 2026']);
    assert.equal(expiry.expiringCounted?.tournament, 'Sudirman Cup 2025');
    // Since Sudirman Cup 2025 is the expiring Team Event, the 2nd Team Event (4,267) IS eligible!
    assert.equal(expiry.nonExpiringEleventhFloor, 4267);
  });
});

describe('BWF World Tour Finals (G2L1) GCR 16.2 Round-Robin tie-breakers (Rin Iwanaga / Kie Nakanishi regression)', () => {
  it('ranks 2-way 1–2 tie by head-to-head: 3rd gets 8,900 and 4th gets 7,800', () => {
    const groupAMatches: ParsedMatch[] = [
      // Pratiwi/Ramadhanti (2-1) & Baek/Lee (2-1) advance to SF; Tan/Thinaah (1-2) beat Iwanaga/Nakanishi (1-2) H2H
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2026-12-09',
        winnerNames: ['Rin Iwanaga', 'Kie Nakanishi'],
        loserNames: ['Amallia Cahaya Pratiwi', 'Siti Fadia Silva Ramadhanti'],
        winnerCountry: 'JPN',
        loserCountry: 'INA',
        score: '21-16, 21-14',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2026-12-09',
        winnerNames: ['Baek Ha-na', 'Lee So-hee'],
        loserNames: ['Pearly Tan', 'Thinaah Muralitharan'],
        winnerCountry: 'KOR',
        loserCountry: 'MAS',
        score: '22-20, 16-21, 21-11',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2026-12-10',
        winnerNames: ['Baek Ha-na', 'Lee So-hee'],
        loserNames: ['Rin Iwanaga', 'Kie Nakanishi'],
        winnerCountry: 'KOR',
        loserCountry: 'JPN',
        score: '21-12, 21-11',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2026-12-10',
        winnerNames: ['Amallia Cahaya Pratiwi', 'Siti Fadia Silva Ramadhanti'],
        loserNames: ['Pearly Tan', 'Thinaah Muralitharan'],
        winnerCountry: 'INA',
        loserCountry: 'MAS',
        score: '20-22, 21-9, 21-19',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2026-12-11',
        winnerNames: ['Pearly Tan', 'Thinaah Muralitharan'],
        loserNames: ['Rin Iwanaga', 'Kie Nakanishi'],
        winnerCountry: 'MAS',
        loserCountry: 'JPN',
        score: '21-15, 18-21, 21-18',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2026-12-11',
        winnerNames: ['Amallia Cahaya Pratiwi', 'Siti Fadia Silva Ramadhanti'],
        loserNames: ['Baek Ha-na', 'Lee So-hee'],
        winnerCountry: 'INA',
        loserCountry: 'KOR',
        score: '21-23, 21-16, 21-16',
        isWalkover: false,
      },
      // Knockout SF matches confirming Pratiwi/Ramadhanti & Baek/Lee advanced
      {
        roundRaw: 'Semifinal',
        roundTier: 1,
        matchDate: '2026-12-12',
        winnerNames: ['Liu Shengshu', 'Tan Ning'],
        loserNames: ['Amallia Cahaya Pratiwi', 'Siti Fadia Silva Ramadhanti'],
        winnerCountry: 'CHN',
        loserCountry: 'INA',
        score: '21-15, 21-14',
        isWalkover: false,
      },
      {
        roundRaw: 'Semifinal',
        roundTier: 1,
        matchDate: '2026-12-12',
        winnerNames: ['Yuki Fukushima', 'Mayu Matsumoto'],
        loserNames: ['Baek Ha-na', 'Lee So-hee'],
        winnerCountry: 'JPN',
        loserCountry: 'KOR',
        score: '21-18, 21-19',
        isWalkover: false,
      },
      {
        roundRaw: 'Final',
        roundTier: 0,
        matchDate: '2026-12-13',
        winnerNames: ['Liu Shengshu', 'Tan Ning'],
        loserNames: ['Yuki Fukushima', 'Mayu Matsumoto'],
        winnerCountry: 'CHN',
        loserCountry: 'JPN',
        score: '21-17, 21-16',
        isWalkover: false,
      },
    ];

    const results = evaluateDisciplineProgress(
      groupAMatches,
      makeWtfTournament('Completed'),
      'WD',
      'https://en.wikipedia.org/wiki/2026_BWF_World_Tour_Finals',
    );
    const byName = (needle: string) =>
      results.find((r) => r.competitorName.toLowerCase().includes(needle.toLowerCase()));

    const pearly = byName('Pearly Tan');
    const iwanaga = byName('Rin Iwanaga');
    const baek = byName('Baek Ha-na');
    const liu = byName('Liu Shengshu');

    assert.equal(pearly?.roundLabel, 'Group (3rd)');
    assert.equal(pearly?.earnedPoints, 8900);
    assert.equal(iwanaga?.roundLabel, 'Group (4th)');
    assert.equal(iwanaga?.earnedPoints, 7800);
    assert.equal(baek?.earnedPoints, 10000);
    assert.equal(liu?.earnedPoints, 14000);
  });

  it('places withdrawn/walkover player 4th (7,800) behind non-withdrawn 0–2 player (3rd = 8,900)', () => {
    const groupBMatches: ParsedMatch[] = [
      {
        roundRaw: 'Group B',
        roundTier: 2,
        matchDate: '2025-12-17',
        winnerNames: ['Shi Yuqi'],
        loserNames: ['Chou Tien-chen'],
        winnerCountry: 'CHN',
        loserCountry: 'TPE',
        score: '21-15, 21-14',
        isWalkover: false,
      },
      {
        roundRaw: 'Group B',
        roundTier: 2,
        matchDate: '2025-12-18',
        winnerNames: ['Kodai Naraoka'],
        loserNames: ['Chou Tien-chen'],
        winnerCountry: 'JPN',
        loserCountry: 'TPE',
        score: '21-19, 21-18',
        isWalkover: false,
      },
      {
        roundRaw: 'Group B',
        roundTier: 2,
        matchDate: '2025-12-18',
        winnerNames: ['Shi Yuqi'],
        loserNames: ['Li Shifeng'],
        winnerCountry: 'CHN',
        loserCountry: 'CHN',
        score: 'w/o',
        isWalkover: true,
      },
      {
        roundRaw: 'Semifinal',
        roundTier: 1,
        matchDate: '2025-12-20',
        winnerNames: ['Shi Yuqi'],
        loserNames: ['Kodai Naraoka'],
        winnerCountry: 'CHN',
        loserCountry: 'JPN',
        score: '21-12, 21-15',
        isWalkover: false,
      },
      {
        roundRaw: 'Final',
        roundTier: 0,
        matchDate: '2025-12-21',
        winnerNames: ['Shi Yuqi'],
        loserNames: ['Viktor Axelsen'],
        winnerCountry: 'CHN',
        loserCountry: 'DEN',
        score: '21-18, 21-17',
        isWalkover: false,
      },
    ];

    const results = evaluateDisciplineProgress(
      groupBMatches,
      makeWtfTournament('Completed'),
      'MS',
      'https://en.wikipedia.org/wiki/2025_BWF_World_Tour_Finals',
    );
    const chou = results.find((r) => r.competitorName === 'Chou Tien-chen');
    const li = results.find((r) => r.competitorName === 'Li Shifeng');
    assert.equal(chou?.roundLabel, 'Group (3rd)');
    assert.equal(chou?.earnedPoints, 8900);
    assert.equal(li?.roundLabel, 'Group (4th)');
    assert.equal(li?.earnedPoints, 7800);
  });
});

describe('Early-shifted annual tournament expiry & no double-expiry (Kim/Kong + Iwanaga/Nakanishi regressions)', () => {
  it('expires prior-year BWF World Tour Finals for non-participants when new edition shifts a week earlier', () => {
    const priorWtf2025 = {
      tournament: 'HSBC BWF World Tour Finals 2025',
      date: '2025-12-17',
      gradeCode: 'G2L1' as const,
      level: 'World Tour Finals',
      round: 'Group (3rd)',
      points: 8900,
      isCounted: true,
    };

    // Week 50 of 2026 is Dec 7–13, whereas 2025 WTF was Week 51 (Dec 17, 2025).
    // Passing activeTournamentNames=['BWF World Tour Finals 2026'] must expire the 2025 edition for non-qualifiers!
    assert.equal(
      isPriorTournamentExpiringThisWeek(priorWtf2025, '2026-12-07', undefined, [
        'BWF World Tour Finals 2026',
      ]),
      true,
    );
  });

  it('never double-expires 2025 WTF or flags 2026 WTF as expiring in the following week', () => {
    const iwanagaFloor = buildFloorResultFromExtranetBreakdown(75814, 20, [
      { tournament: 'Japan Masters 2026', date: '2026-11-15', round: 'W', points: 9200, counted: true },
      { tournament: 'BWF World Tour Finals 2025', date: '2025-12-21', round: 'Group 4th', points: 7800, counted: true },
      { tournament: 'French Open 2026', date: '2026-10-25', round: 'SF', points: 7700, counted: true },
      { tournament: 'Thailand Open 2026', date: '2026-05-17', round: 'RU', points: 7800, counted: true },
      { tournament: 'Uber Cup 2026', date: '2026-05-03', round: 'Team', points: 8914, counted: true },
      { tournament: 'China Open 2026', date: '2026-07-26', round: 'QF', points: 6600, counted: true },
      { tournament: 'Indonesia Open 2026', date: '2026-06-07', round: 'QF', points: 6600, counted: true },
      { tournament: 'Asia Championships 2026', date: '2026-04-12', round: 'QF', points: 6600, counted: true },
      { tournament: 'World Championships 2026', date: '2026-08-23', round: 'R16', points: 6000, counted: true },
      { tournament: 'Korea Open 2026', date: '2026-11-08', round: 'QF', points: 8600, counted: true },
      { tournament: 'Hong Kong Open 2026', date: '2026-11-22', round: 'QF', points: 5040, counted: false },
    ]);

    const wtf2026Progress: PlayerTournamentProgress = {
      competitorName: 'Rin Iwanaga / Kie Nakanishi',
      normalizedKey: 'rin iwanaga / kie nakanishi',
      tokenKey: 'iwanaga kie nakanishi rin',
      countryName: 'JPN',
      discipline: 'WD',
      tournamentId: 'wtf-2026',
      tournamentName: 'BWF World Tour Finals 2026',
      gradeCode: 'G2L1',
      gradeLabel: 'BWF World Tour Finals',
      finishIndex: 3,
      roundLabel: 'Group (4th)',
      status: 'Eliminated',
      earnedPoints: 7800,
      matchesWon: 1,
      matchesLost: 2,
      isStillInTournament: false,
      nextRoundLabel: null,
      nextMatchPoints: null,
      maxTournamentPoints: null,
      resultUrl: 'https://en.wikipedia.org/wiki/2026_BWF_World_Tour_Finals',
      bwfResultsUrl: 'https://bwfworldtourfinals.bwfbadminton.com/',
    };

    const wtf2025Expiring: ExpiringResult = {
      competitorName: 'Rin Iwanaga / Kie Nakanishi',
      normalizedKey: 'rin iwanaga / kie nakanishi',
      tokenKey: 'iwanaga kie nakanishi rin',
      discipline: 'WD',
      tournamentName: '2025 BWF World Tour Finals',
      expiringPoints: 7800,
      lastYearFinish: 'Defending Quarterfinalist',
      resultUrl: 'https://en.wikipedia.org/wiki/2025_BWF_World_Tour_Finals',
    };

    // Week 50 completed folding: 75,814 - 7,800 + 7,800 = 75,814
    const compProj = computeLiveProjectionForEntry(
      {
        id: 'wd-rin-iwanaga-kie-nakanishi',
        rank: 5,
        name: 'Rin Iwanaga / Kie Nakanishi',
        countryCode: 'JPN',
        points: 75814,
        tournamentsCount: 20,
        exactTenthBest: iwanagaFloor.tenthBestFloor,
        exactEleventhBest: iwanagaFloor.eleventhBestFloor,
        floorData: iwanagaFloor,
        weekStart: '2026-12-07',
        activeTournamentNames: ['BWF World Tour Finals 2026'],
      },
      [wtf2026Progress],
      [wtf2025Expiring],
    );
    assert.equal(compProj.projectedPoints, 75814);

    const foldedFloor = applyCompletedToFloorData(
      iwanagaFloor,
      compProj,
      [wtf2026Progress],
      [wtf2025Expiring],
      '2026-12-13',
      20,
    );
    assert.ok(foldedFloor);
    assert.equal(foldedFloor.solverPartition?.unshownCount, 0);

    // Even if 2025 WTF somehow leaked into Week 51 expiring list, Step 2 MUST NOT expire it again!
    const week51Proj = computeLiveProjectionForEntry(
      {
        id: 'wd-rin-iwanaga-kie-nakanishi',
        rank: 5,
        name: 'Rin Iwanaga / Kie Nakanishi',
        countryCode: 'JPN',
        points: 75814,
        tournamentsCount: 20,
        exactTenthBest: foldedFloor.tenthBestFloor,
        exactEleventhBest: foldedFloor.eleventhBestFloor,
        floorData: foldedFloor,
        weekStart: '2026-12-14',
        activeTournamentNames: [],
      },
      [],
      [wtf2025Expiring],
    );
    assert.equal(week51Proj.expiringPoints, 0);
    assert.equal(week51Proj.projectedPoints, 75814);

    const breakdown = buildPlayerLivePointsBreakdown({
      officialPoints: 75814,
      tournamentsCount: 20,
      floorData: foldedFloor,
      projection: week51Proj,
      matchedExpiring: wtf2025Expiring,
      weekDisplay: 'Mon, Dec 14 – Sun, Dec 20, 2026',
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20',
      activeTournamentNames: [],
    });
    const wtf2026Item = breakdown.items.find((i) => i.tournament === 'BWF World Tour Finals 2026');
    assert.equal(wtf2026Item?.status, 'counted');
    assert.equal(breakdown.livePoints, 75814);
  });
});

describe('Clause 5.1 (<10 events), partial solverPartition, and exact #10 replacement (Meida & Hsu regressions)', () => {
  it('respects solverPartition.knownUsedCount on partial floors when promoting #11 (Isyana/Rinjani regression)', () => {
    const partialFloor: PlayerFloorResult = {
      tenthBestFloor: 3500,
      eleventhBestFloor: 3000,
      countedPriorScores: [5500, 5000, 4800, 4500, 4200, 4000, 3800, 3500, 3000],
      priorTournaments: [
        { tournament: '2025 Odisha Masters', date: '2025-12-14', gradeCode: 'G2L6', level: 'Super 100', round: 'W', points: 5500 },
        { tournament: 'Event B', date: '2026-08-01', gradeCode: 'G2L5', level: 'Super 300', round: 'SF', points: 5000 },
        { tournament: 'Event C', date: '2026-07-01', gradeCode: 'G2L5', level: 'Super 300', round: 'SF', points: 4800 },
        { tournament: 'Event D', date: '2026-06-01', gradeCode: 'G2L6', level: 'Super 100', round: 'RU', points: 4500 },
        { tournament: 'Event E', date: '2026-05-01', gradeCode: 'G2L6', level: 'Super 100', round: 'SF', points: 4200 },
        { tournament: 'Event F', date: '2026-04-01', gradeCode: 'G3_IC', level: 'Int. Challenge', round: 'W', points: 4000 },
        { tournament: 'Event G', date: '2026-03-01', gradeCode: 'G2L6', level: 'Super 100', round: 'SF', points: 3800 },
        { tournament: 'Event H', date: '2026-02-01', gradeCode: 'G2L6', level: 'Super 100', round: 'QF', points: 3500 },
        { tournament: 'Event I (#11 outside)', date: '2026-01-15', gradeCode: 'G2L6', level: 'Super 100', round: 'QF', points: 3000 },
      ],
      teamEventNames: ['Uber Cup 2026'],
      solverPartition: {
        knownUsedCount: 8,
        unshownCount: 2,
        unshownPointsTotal: 7670,
      },
      source: 'profile-exact',
    };

    const info = inspectFloorExpiringForWeek(partialFloor, '2026-12-07', undefined, ['Odisha Masters 2026']);
    assert.equal(info.expiringCounted?.tournament, '2025 Odisha Masters');
    // Must promote index 8 (3,000) because knownUsedCount=8 and totalCountedSlots=8+2=10!
    assert.equal(info.nonExpiringEleventhFloor, 3000);
  });

  it('adds 100% of earned points under Clause 5.1 when tournamentsCount < 10', () => {
    const progress: PlayerTournamentProgress = {
      competitorName: 'Rising Pair',
      normalizedKey: 'rising pair',
      tokenKey: 'pair rising',
      countryName: 'MAS',
      discipline: 'WD',
      tournamentId: 'ic-2026',
      tournamentName: 'Bangladesh International 2026',
      gradeCode: 'G3_IC',
      gradeLabel: 'International Challenge',
      finishIndex: 0,
      roundLabel: 'Champion',
      status: 'Champion',
      earnedPoints: 4000,
      matchesWon: 5,
      matchesLost: 0,
      isStillInTournament: false,
      nextRoundLabel: null,
      nextMatchPoints: null,
      maxTournamentPoints: null,
      resultUrl: 'https://example.com',
      bwfResultsUrl: 'https://example.com',
    };

    const proj = computeLiveProjectionForEntry(
      {
        id: 'wd-rising-pair',
        rank: 95,
        name: 'Rising Pair',
        countryCode: 'MAS',
        points: 12000,
        tournamentsCount: 6,
      },
      [progress],
      [],
    );
    assert.equal(proj.projectedDelta, 4000);
    assert.equal(proj.projectedPoints, 16000);
  });

  it('computes exact #10 replacement with Extranet breakdown (Hsu Yin-Hui / Lin Jhih Yun regression: 70,290)', () => {
    const hsuFloor = buildFloorResultFromExtranetBreakdown(67324, 18, [
      { tournament: 'Hylo Open 2026', date: '2026-11-01', round: 'RU', points: 7800, counted: true },
      { tournament: 'Arctic Open 2026', date: '2026-10-11', round: 'RU', points: 7800, counted: true },
      { tournament: 'Japan Open 2026', date: '2026-07-19', round: 'SF', points: 7700, counted: true },
      { tournament: 'Uber Cup 2026', date: '2026-05-03', round: 'Team', points: 7750, counted: true },
      { tournament: 'Malaysia Open 2026', date: '2026-01-11', round: 'QF', points: 6600, counted: true },
      { tournament: 'Japan Masters 2026', date: '2026-11-15', round: 'SF', points: 6420, counted: true },
      { tournament: 'Australian Open 2026', date: '2026-11-22', round: 'SF', points: 6420, counted: true },
      { tournament: 'World Championships 2026', date: '2026-08-23', round: 'R16', points: 6000, counted: true },
      { tournament: 'Extra Event 2026', date: '2026-09-10', round: 'QF', points: 4900, counted: true },
      { tournament: 'Tenth Event 2026', date: '2026-04-12', round: 'R16', points: 5934, counted: true },
      { tournament: 'Canada Open 2026', date: '2026-07-05', round: 'QF', points: 3850, counted: false },
    ]);

    // Ensure sorted 10th-best is 4,900 vs actual 5,934 scenario: test exact 5,934 as #10
    const hsuFloorExact = buildFloorResultFromExtranetBreakdown(67324, 18, [
      { tournament: 'Hylo Open 2026', date: '2026-11-01', round: 'RU', points: 7800, counted: true },
      { tournament: 'Arctic Open 2026', date: '2026-10-11', round: 'RU', points: 7800, counted: true },
      { tournament: 'Japan Open 2026', date: '2026-07-19', round: 'SF', points: 7700, counted: true },
      { tournament: 'Malaysia Open 2026', date: '2026-01-11', round: 'QF', points: 6600, counted: true },
      { tournament: 'Japan Masters 2026', date: '2026-11-15', round: 'SF', points: 6420, counted: true },
      { tournament: 'Australian Open 2026', date: '2026-11-22', round: 'SF', points: 6420, counted: true },
      { tournament: 'Event 7', date: '2026-09-10', round: 'SF', points: 6420, counted: true },
      { tournament: 'Event 8', date: '2026-08-10', round: 'QF', points: 6230, counted: true },
      { tournament: 'World Championships 2026', date: '2026-08-23', round: 'R16', points: 6000, counted: true },
      { tournament: 'Uber Cup 2026', date: '2026-05-03', round: 'Team', points: 5934, counted: true },
      { tournament: 'Asia Championships 2026', date: '2026-04-12', round: 'R16', points: 4800, counted: false },
    ]);
    assert.ok(hsuFloor.priorTournaments.length > 0);
    assert.equal(hsuFloorExact.tenthBestFloor, 5934);

    const hsuWtf: PlayerTournamentProgress = {
      competitorName: 'Hsu Yin-Hui / Lin Jhih Yun',
      normalizedKey: 'hsu yin hui / lin jhih yun',
      tokenKey: 'hsu hui jhih lin yin yun',
      countryName: 'TPE',
      discipline: 'WD',
      tournamentId: 'wtf-2026',
      tournamentName: 'BWF World Tour Finals 2026',
      gradeCode: 'G2L1',
      gradeLabel: 'BWF World Tour Finals',
      finishIndex: 3,
      roundLabel: 'Group (3rd)',
      status: 'Eliminated',
      earnedPoints: 8900,
      matchesWon: 1,
      matchesLost: 2,
      isStillInTournament: false,
      nextRoundLabel: null,
      nextMatchPoints: null,
      maxTournamentPoints: null,
      resultUrl: 'https://en.wikipedia.org/wiki/2026_BWF_World_Tour_Finals',
      bwfResultsUrl: 'https://bwfworldtourfinals.bwfbadminton.com/',
    };

    const proj = computeLiveProjectionForEntry(
      {
        id: 'wd-hsu-yin-hui-lin-jhih-yun',
        rank: 6,
        name: 'Hsu Yin-Hui / Lin Jhih Yun',
        countryCode: 'TPE',
        points: 67324,
        tournamentsCount: 18,
        exactTenthBest: hsuFloorExact.tenthBestFloor,
        exactEleventhBest: hsuFloorExact.eleventhBestFloor,
        floorData: hsuFloorExact,
        weekStart: '2026-12-07',
        activeTournamentNames: ['BWF World Tour Finals 2026'],
      },
      [hsuWtf],
      [],
    );

    assert.equal(proj.projectedDelta, 2966);
    assert.equal(proj.projectedPoints, 70290);
  });
});

describe('BWF Section 5.3.3.1 — Effective 1 January 2027 V1.0 rules & strict 2026 non-regression', () => {
  it('enforces exact 2027-01-01 effective-date boundary with zero impact on 2026 dates or undated calls', () => {
    assert.equal(isBwf2027RulesEffective(undefined), false);
    assert.equal(isBwf2027RulesEffective(null), false);
    assert.equal(isBwf2027RulesEffective(2026), false);
    assert.equal(isBwf2027RulesEffective('2026-12-31'), false);
    assert.equal(isBwf2027RulesEffective('Denmark Open 2026'), false);

    assert.equal(isBwf2027RulesEffective(2027), true);
    assert.equal(isBwf2027RulesEffective('2027-01-01'), true);
    assert.equal(isBwf2027RulesEffective('Malaysia Open 2027'), true);

    assert.equal(getBwfSpecMeta('2026-12-31').specVersion, BWF_V6_SPEC_VERSION);
    assert.equal(getBwfSpecMeta('2026-12-31').is2027, false);
    assert.equal(getBwfSpecMeta('2027-01-01').specVersion, BWF_2027_SPEC_VERSION);
    assert.equal(getBwfSpecMeta('2027-01-01').is2027, true);

    assert.equal(getBwfPointsTableRows('2026-12-31').length, 13);
    assert.equal(getBwfPointsTableRows('2027-01-01').length, 15);
  });

  it('preserves 2026 V6.0 point table verbatim while applying exact 2027 V1.0 point table from 2027-01-01', () => {
    // 2026 V6.0 checks (must remain 100% unchanged)
    assert.equal(getPointsForFinish('G1', 0, '2026-08-23'), 14500);
    assert.equal(getPointsForFinish('G1', 6, '2026-08-23'), 1450);
    assert.equal(getPointsForFinish('G2L1', 0, '2026-12-13'), 14000);
    assert.equal(getPointsForFinish('G2L2', 0, '2026-01-11'), 12000);
    assert.equal(getPointsForFinish('G2L2_250K', 0, '2026-06-07'), 12700);
    assert.equal(getPointsForFinish('G2L2_500K', 0, '2026-07-26'), 13500);
    assert.equal(getPointsForFinish('G2L3', 0, '2026-10-25'), 11000);
    assert.deepEqual(getWtfStagePoints('2026-12-13'), {
      winner: 14000,
      runnerUp: 12000,
      semi: 10000,
      group3rd: 8900,
      group4th: 7800,
    });
    assert.deepEqual(getOlympicMedalPoints('2026-08-01'), {
      gold: 14500,
      silver: 12500,
      bronze: 11500,
      fourth: 10500,
    });

    // 2027 V1.0 checks (official Section 5.3.3.1 Effective 01 January 2027 V1.0)
    assert.equal(getPointsForFinish('G1', 0, '2027-08-22'), 16500);
    assert.equal(getPointsForFinish('G1', 1, '2027-08-22'), 14100);
    assert.equal(getPointsForFinish('G1', 2, '2027-08-22'), 11600);
    assert.equal(getPointsForFinish('G1', 3, '2027-08-22'), 9000);
    assert.equal(getPointsForFinish('G1', 4, '2027-08-22'), 6600);
    assert.equal(getPointsForFinish('G1', 5, '2027-08-22'), 4000);
    assert.equal(getPointsForFinish('G1', 6, '2027-08-22'), 1650);
    assert.equal(getPointsForFinish('G1', 10, '2027-08-22'), 85);

    assert.equal(getPointsForFinish('G2L1', 0, '2027-12-12'), 16000);
    assert.equal(getPointsForFinish('G2L1', 1, '2027-12-12'), 13600);
    assert.equal(getPointsForFinish('G2L1', 2, '2027-12-12'), 11300);
    assert.equal(getPointsForFinish('G2L1', 3, '2027-12-12'), 8800);

    assert.equal(getPointsForFinish('G2L2_500K', 0, '2027-07-25'), 15000);
    assert.equal(getPointsForFinish('G2L2_500K', 5, '2027-07-25'), 3700);
    assert.equal(getPointsForFinish('G2L2_250K', 0, '2027-06-06'), 14200);
    assert.equal(getPointsForFinish('G2L2_250K', 3, '2027-06-06'), 8000);
    assert.equal(getPointsForFinish('G2L2', 0, '2027-01-24'), 13500);
    assert.equal(getPointsForFinish('G2L2', 4, '2027-01-24'), 5400);
    assert.equal(getPointsForFinish('G2L2', 5, '2027-01-24'), 3300);
    assert.equal(getPointsForFinish('G2L2', 6, '2027-01-24'), 1350);

    // New 2027 Super 750 prize-money bonus tiers
    assert.equal(getPointsForFinish('G2L3_500K', 0, '2027-09-12'), 12500);
    assert.equal(getPointsForFinish('G2L3_500K', 2, '2027-09-12'), 8800);
    assert.equal(getPointsForFinish('G2L3_250K', 0, '2027-09-12'), 11700);
    assert.equal(getPointsForFinish('G2L3_250K', 3, '2027-09-12'), 6400);
    assert.equal(getPointsForFinish('G2L3', 0, '2027-09-12'), 11000);

    // Unchanged tiers in 2027
    assert.equal(getPointsForFinish('G2L4', 0, '2027-05-01'), 9200);
    assert.equal(getPointsForFinish('G2L5', 0, '2027-05-01'), 7000);
    assert.equal(getPointsForFinish('G2L6', 0, '2027-05-01'), 5500);
    assert.equal(getPointsForFinish('G3_IC', 0, '2027-05-01'), 4000);
    assert.equal(getPointsForFinish('G4', 0, '2027-05-01'), 400);

    assert.deepEqual(getWtfStagePoints('2027-12-12'), {
      winner: 16000,
      runnerUp: 13600,
      semi: 11300,
      group3rd: 10050,
      group4th: 8800,
    });
    assert.deepEqual(getOlympicMedalPoints('2028-07-30'), {
      gold: 16500,
      silver: 14100,
      bronze: 12850,
      fourth: 11600,
    });
  });

  it('applies 2027 World Tour tier reclassifications and prize thresholds without altering 2026 tiers', () => {
    // 2026 tiers unchanged
    assert.equal(classifyBwfGrade('Denmark Open 2026', '', 'US$950,000', '2026-10-13'), 'G2L3');
    assert.equal(classifyBwfGrade('Hong Kong Open 2026', '', 'US$500,000', '2026-09-08'), 'G2L4');
    assert.equal(classifyBwfGrade('Singapore Open 2026', '', 'US$950,000', '2026-05-26'), 'G2L3');
    assert.equal(classifyBwfGrade('German Open 2026', '', 'US$250,000', '2026-02-24'), 'G2L5');
    assert.equal(classifyBwfGrade('Hylo Open 2026', '', 'US$500,000', '2026-10-27'), 'G2L4');
    assert.equal(classifyBwfGrade('Syed Modi International 2026', '', 'US$250,000', '2026-11-24'), 'G2L5');
    assert.equal(classifyBwfGrade('China Open 2026', '', 'US$2,000,000', '2026-07-21'), 'G2L2_500K');

    // 2027 restructured World Tour tiers & updated $2.0M Super 1000 / $1.1M Super 750 prize thresholds
    assert.equal(classifyBwfGrade('Denmark Open 2027', '', 'US$2,000,000', '2027-10-12'), 'G2L2');
    assert.equal(classifyBwfGrade('China Open 2027', '', 'US$2,250,000', '2027-07-20'), 'G2L2_250K');
    assert.equal(classifyBwfGrade('Indonesia Open 2027', '', 'US$2,500,000', '2027-06-01'), 'G2L2_500K');
    assert.equal(classifyBwfGrade('Hong Kong Open 2027', '', 'US$1,100,000', '2027-09-07'), 'G2L3');
    assert.equal(classifyBwfGrade('Japan Open 2027', '', 'US$1,350,000', '2027-07-13'), 'G2L3_250K');
    assert.equal(classifyBwfGrade('India Open 2027', '', 'US$1,600,000', '2027-01-19'), 'G2L3_500K');
    assert.equal(classifyBwfGrade('Singapore Open 2027', '', 'US$560,000', '2027-05-25'), 'G2L4');
    assert.equal(classifyBwfGrade('German Open 2027', '', 'US$560,000', '2027-02-23'), 'G2L4');
    assert.equal(classifyBwfGrade('Hylo Open 2027', '', 'US$290,000', '2027-10-26'), 'G2L5');
    assert.equal(classifyBwfGrade('Syed Modi International 2027', '', 'US$140,000', '2027-11-23'), 'G2L6');
    assert.equal(classifyBwfGrade('Philippines Open 2027', '', 'US$140,000', '2027-03-02'), 'G2L6');
    assert.equal(classifyBwfGrade('China Super 100 2027', '', 'US$140,000', '2027-09-14'), 'G2L6');
    assert.equal(classifyBwfGrade('Nordic Restricted Entry 2027', 'Restricted Entry', '', '2027-04-10'), 'G4');
  });

  it('scores 2027 World Tour Finals with 3x15 set scores and updated WTF points (16,000 / 13,600 / 11,300 / 10,050 / 8,800)', () => {
    const wtf2027: CurrentWeekTournament = {
      ...makeWtfTournament('Completed'),
      id: 'wtf-2027',
      name: 'BWF World Tour Finals 2027',
      winnerPoints: 16000,
      runnerUpPoints: 13600,
      semiPoints: 11300,
      qfPoints: 8800,
      startDate: '2027-12-08',
      endDate: '2027-12-12',
    };

    const matches3x15: ParsedMatch[] = [
      // Group A: Player A (3-0) & Player B (2-1) advance; Player C (1-2) & Player D (0-3) eliminated -> C=3rd (10,050), D=4th (8,800)
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2027-12-08',
        winnerNames: ['An Se-young'],
        loserNames: ['Wang Zhiyi'],
        winnerCountry: 'KOR',
        loserCountry: 'CHN',
        score: '15-11, 16-14',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2027-12-08',
        winnerNames: ['Akane Yamaguchi'],
        loserNames: ['Tomoka Miyazaki'],
        winnerCountry: 'JPN',
        loserCountry: 'JPN',
        score: '15-12, 13-15, 21-20',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2027-12-09',
        winnerNames: ['An Se-young'],
        loserNames: ['Akane Yamaguchi'],
        winnerCountry: 'KOR',
        loserCountry: 'JPN',
        score: '15-9, 15-10',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2027-12-09',
        winnerNames: ['Wang Zhiyi'],
        loserNames: ['Tomoka Miyazaki'],
        winnerCountry: 'CHN',
        loserCountry: 'JPN',
        score: '15-13, 15-8',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2027-12-10',
        winnerNames: ['An Se-young'],
        loserNames: ['Tomoka Miyazaki'],
        winnerCountry: 'KOR',
        loserCountry: 'JPN',
        score: '15-7, 15-11',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 2,
        matchDate: '2027-12-10',
        winnerNames: ['Wang Zhiyi'],
        loserNames: ['Akane Yamaguchi'],
        winnerCountry: 'CHN',
        loserCountry: 'JPN',
        score: '15-12, 15-13',
        isWalkover: false,
      },
      {
        roundRaw: 'Semifinal',
        roundTier: 1,
        matchDate: '2027-12-11',
        winnerNames: ['An Se-young'],
        loserNames: ['Han Yue'],
        winnerCountry: 'KOR',
        loserCountry: 'CHN',
        score: '15-10, 15-12',
        isWalkover: false,
      },
      {
        roundRaw: 'Semifinal',
        roundTier: 1,
        matchDate: '2027-12-11',
        winnerNames: ['Wang Zhiyi'],
        loserNames: ['Chen Yufei'],
        winnerCountry: 'CHN',
        loserCountry: 'CHN',
        score: '15-13, 12-15, 15-11',
        isWalkover: false,
      },
      {
        roundRaw: 'Final',
        roundTier: 0,
        matchDate: '2027-12-12',
        winnerNames: ['An Se-young'],
        loserNames: ['Wang Zhiyi'],
        winnerCountry: 'KOR',
        loserCountry: 'CHN',
        score: '15-12, 15-9',
        isWalkover: false,
      },
    ];

    const res = evaluateDisciplineProgress(matches3x15, wtf2027, 'WS', 'https://example.com/wtf-2027');
    const find = (n: string) => res.find((r) => r.competitorName === n);

    assert.equal(find('An Se-young')?.earnedPoints, 16000);
    assert.equal(find('Wang Zhiyi')?.earnedPoints, 13600);
    assert.equal(find('Han Yue')?.earnedPoints, 11300);
    assert.equal(find('Akane Yamaguchi')?.roundLabel, 'Group (3rd)');
    assert.equal(find('Akane Yamaguchi')?.earnedPoints, 10050);
    assert.equal(find('Tomoka Miyazaki')?.roundLabel, 'Group (4th)');
    assert.equal(find('Tomoka Miyazaki')?.earnedPoints, 8800);
  });

  it('scores 2027 Super 1000 Singles 48-player group stage (2nd = 3,300, 3rd = 1,350, R16 = 5,400)', () => {
    const denmark2027: CurrentWeekTournament = {
      id: 'denmark-2027',
      name: 'Denmark Open 2027',
      gradeCode: 'G2L2',
      gradeLabel: 'Grade 2 — World Tour',
      levelLabel: 'Level 2 · Super 1000 / Asian Champs',
      host: 'Odense, Denmark',
      venue: 'Jyske Bank Arena',
      startDate: '2027-10-12',
      endDate: '2027-10-22',
      prizeMoney: 'US$2,000,000',
      winnerPoints: 13500,
      runnerUpPoints: 11500,
      semiPoints: 9500,
      qfPoints: 7400,
      bwfResultsUrl: 'https://example.com/denmark-2027',
      sourceUrl: 'https://example.com/denmark-2027',
      matchCount: 4,
      status: 'Completed',
      activeDisciplines: ['MS'],
    };

    const matches: ParsedMatch[] = [
      {
        roundRaw: 'Group A',
        roundTier: 4,
        matchDate: '2027-10-12',
        winnerNames: ['Viktor Axelsen'],
        loserNames: ['Anders Antonsen'],
        winnerCountry: 'DEN',
        loserCountry: 'DEN',
        score: '15-12, 15-11',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 4,
        matchDate: '2027-10-13',
        winnerNames: ['Viktor Axelsen'],
        loserNames: ['Rasmus Gemke'],
        winnerCountry: 'DEN',
        loserCountry: 'DEN',
        score: '15-10, 15-9',
        isWalkover: false,
      },
      {
        roundRaw: 'Group A',
        roundTier: 4,
        matchDate: '2027-10-14',
        winnerNames: ['Anders Antonsen'],
        loserNames: ['Rasmus Gemke'],
        winnerCountry: 'DEN',
        loserCountry: 'DEN',
        score: '15-13, 15-12',
        isWalkover: false,
      },
      {
        roundRaw: 'Round of 16',
        roundTier: 3,
        matchDate: '2027-10-17',
        winnerNames: ['Shi Yuqi'],
        loserNames: ['Viktor Axelsen'],
        winnerCountry: 'CHN',
        loserCountry: 'DEN',
        score: '15-13, 14-16, 15-11',
        isWalkover: false,
      },
    ];

    const res = evaluateDisciplineProgress(matches, denmark2027, 'MS', 'https://example.com/denmark-2027');
    const find = (n: string) => res.find((r) => r.competitorName === n);

    assert.equal(find('Viktor Axelsen')?.earnedPoints, 5400);
    assert.equal(find('Anders Antonsen')?.roundLabel, 'Group (2nd)');
    assert.equal(find('Anders Antonsen')?.earnedPoints, 3300);
    assert.equal(find('Rasmus Gemke')?.roundLabel, 'Group (3rd)');
    assert.equal(find('Rasmus Gemke')?.earnedPoints, 1350);
  });

  it('enforces 2027 Clause 4.4 (opening walkover loss = 0 pts) & Clause 4.5 (DNS forfeits prior matches) only for >= 2027', () => {
    const s500_2027: CurrentWeekTournament = {
      id: 'ger-2027',
      name: 'German Open 2027',
      gradeCode: 'G2L4',
      gradeLabel: 'Grade 2 — World Tour',
      levelLabel: 'Level 4 · Super 500 / European Champs',
      host: 'Mülheim, Germany',
      venue: 'Westenergie Sporthalle',
      startDate: '2027-02-23',
      endDate: '2027-02-28',
      prizeMoney: 'US$560,000',
      winnerPoints: 9200,
      runnerUpPoints: 7800,
      semiPoints: 6420,
      qfPoints: 5040,
      bwfResultsUrl: 'https://example.com/ger-2027',
      sourceUrl: 'https://example.com/ger-2027',
      matchCount: 4,
      status: 'Completed',
      activeDisciplines: ['MS'],
    };

    const matches2027: ParsedMatch[] = [
      // Player A wins R32 by walkover over Player B -> B gets 0 pts (Clause 4.4); A wins by walkover -> keeps points
      {
        roundRaw: 'Round of 32',
        roundTier: 4,
        matchDate: '2027-02-24',
        winnerNames: ['Player A'],
        loserNames: ['Player B'],
        winnerCountry: 'MAS',
        loserCountry: 'INA',
        score: 'w/o',
        isWalkover: true,
      },
      // Player A then gives walkover in R16 -> Clause 4.2.4: won R1 by walkover & gave walkover in R2 => R16 loser pts (3,600)
      {
        roundRaw: 'Round of 16',
        roundTier: 3,
        matchDate: '2027-02-25',
        winnerNames: ['Player C'],
        loserNames: ['Player A'],
        winnerCountry: 'JPN',
        loserCountry: 'MAS',
        score: 'w/o',
        isWalkover: true,
      },
      // Player D wins R32 cleanly, then DNS in R16 -> Clause 4.5: forfeits all points (0 pts)
      {
        roundRaw: 'Round of 32',
        roundTier: 4,
        matchDate: '2027-02-24',
        winnerNames: ['Player D'],
        loserNames: ['Player E'],
        winnerCountry: 'KOR',
        loserCountry: 'THA',
        score: '15-10, 15-12',
        isWalkover: false,
      },
      {
        roundRaw: 'Round of 16',
        roundTier: 3,
        matchDate: '2027-02-25',
        winnerNames: ['Player F'],
        loserNames: ['Player D'],
        winnerCountry: 'CHN',
        loserCountry: 'KOR',
        score: 'DNS',
        isWalkover: true,
        isDns: true,
      },
    ];

    const res2027 = evaluateDisciplineProgress(matches2027, s500_2027, 'MS', 'https://example.com/ger-2027');
    const find2027 = (n: string) => res2027.find((r) => r.competitorName === n);

    assert.equal(find2027('Player B')?.earnedPoints, 0);
    assert.equal(find2027('Player B')?.roundLabel, 'Walkover');
    assert.equal(find2027('Player A')?.earnedPoints, 3600);
    assert.equal(find2027('Player D')?.earnedPoints, 0);
    assert.equal(find2027('Player D')?.roundLabel, 'DNS');
    assert.equal(find2027('Player E')?.earnedPoints, 2220);

    // Same walkover match in 2026 must preserve existing 2026 V6.0 behavior
    const s500_2026: CurrentWeekTournament = {
      ...s500_2027,
      id: 'ger-2026',
      name: 'Indonesia Masters 2026',
      startDate: '2026-01-20',
      endDate: '2026-01-25',
    };
    const res2026 = evaluateDisciplineProgress([matches2027[0]], s500_2026, 'MS', 'https://example.com/ina-2026');
    assert.equal(res2026.find((r) => r.competitorName === 'Player B')?.earnedPoints, 2220);
  });

  it('handles mixed 2026 + 2027 52-week rolling window cleanly (2027 S1000 Champion 13,500 replacing 2026 S1000 Champion 12,000)', () => {
    const floorJan2027 = buildFloorResultFromExtranetBreakdown(100000, 12, [
      { tournament: 'Malaysia Open 2026', date: '2026-01-11', round: 'W', points: 12000, counted: true },
      { tournament: 'All England Open 2026', date: '2026-03-15', round: 'RU', points: 10200, counted: true },
      { tournament: 'Indonesia Open 2026', date: '2026-06-07', round: 'W', points: 12000, counted: true },
      { tournament: 'China Open 2026', date: '2026-07-26', round: 'SF', points: 9500, counted: true },
      { tournament: 'World Championships 2026', date: '2026-08-23', round: 'RU', points: 12500, counted: true },
      { tournament: 'Denmark Open 2026', date: '2026-10-18', round: 'W', points: 11000, counted: true },
      { tournament: 'French Open 2026', date: '2026-10-25', round: 'SF', points: 7700, counted: true },
      { tournament: 'Japan Masters 2026', date: '2026-11-15', round: 'W', points: 9200, counted: true },
      { tournament: 'BWF World Tour Finals 2026', date: '2026-12-13', round: 'SF', points: 10000, counted: true },
      { tournament: 'Singapore Open 2026', date: '2026-05-31', round: 'QF', points: 5900, counted: true },
      { tournament: 'Korea Open 2026', date: '2026-09-06', round: 'QF', points: 5040, counted: false },
    ]);

    const malaysia2027Win: PlayerTournamentProgress = {
      competitorName: 'Test Champion',
      normalizedKey: 'testchampion',
      tokenKey: 'champion test',
      countryName: 'KOR',
      discipline: 'WS',
      tournamentId: 'mas-2027',
      tournamentName: 'Malaysia Open 2027',
      gradeCode: 'G2L2',
      gradeLabel: 'Level 2 · Super 1000 / Asian Champs',
      finishIndex: 0,
      roundLabel: 'Champion',
      status: 'Champion',
      earnedPoints: getPointsForFinish('G2L2', 0, '2027-01-12'),
      matchesWon: 6,
      matchesLost: 0,
      isStillInTournament: false,
      nextRoundLabel: null,
      nextMatchPoints: null,
      maxTournamentPoints: null,
      resultUrl: 'https://example.com/mas-2027',
      bwfResultsUrl: 'https://example.com/mas-2027',
    };

    const malaysia2026Exp: ExpiringResult = {
      competitorName: 'Test Champion',
      normalizedKey: 'testchampion',
      tokenKey: 'champion test',
      discipline: 'WS',
      tournamentName: '2026 Malaysia Open',
      expiringPoints: getPointsForFinish('G2L2', 0, '2026-01-11'),
      lastYearFinish: 'Defending Champion',
      resultUrl: 'https://example.com/mas-2026',
    };

    assert.equal(malaysia2027Win.earnedPoints, 13500);
    assert.equal(malaysia2026Exp.expiringPoints, 12000);

    const proj = computeLiveProjectionForEntry(
      {
        id: 'ws-test-champion',
        rank: 1,
        name: 'Test Champion',
        countryCode: 'KOR',
        points: 100000,
        tournamentsCount: 12,
        exactTenthBest: floorJan2027.tenthBestFloor,
        exactEleventhBest: floorJan2027.eleventhBestFloor,
        floorData: floorJan2027,
        weekStart: '2027-01-11',
        activeTournamentNames: ['Malaysia Open 2027'],
      },
      [malaysia2027Win],
      [malaysia2026Exp],
    );

    assert.equal(proj.projectedDelta, 1500);
    assert.equal(proj.projectedPoints, 101500);

    const breakdown = buildPlayerLivePointsBreakdown({
      officialPoints: 100000,
      tournamentsCount: 12,
      floorData: floorJan2027,
      projection: proj,
      matchedProgress: malaysia2027Win,
      matchedExpiring: malaysia2026Exp,
      weekDisplay: 'Mon, Jan 11 – Sun, Jan 17, 2027',
      weekStart: '2027-01-11',
      weekEnd: '2027-01-17',
      activeTournamentNames: ['Malaysia Open 2027'],
    });
    assert.equal(breakdown.specVersion, BWF_2027_SPEC_VERSION);
    assert.equal(breakdown.livePoints, 101500);
  });
});

describe('Pre-Tuesday BWF Official vs Live Points separation', () => {
  it('keeps the pending prior week active on Monday/Tuesday until BWF publishes the new official asOfDate', () => {
    const monDec14 = new Date('2026-12-14T09:00:00Z');
    const tueDec15BeforePublish = new Date('2026-12-15T06:00:00Z');
    const tueDec15AfterPublish = new Date('2026-12-15T10:00:00Z');

    // Before BWF publishes Dec 15 official rankings (still Dec 8): pending week stays Week 50 (Dec 7–13)
    const wMon = getCurrentTournamentWeekWindow(monDec14, '2026-12-08');
    assert.equal(wMon.weekStart, '2026-12-07');
    assert.equal(wMon.weekEnd, '2026-12-13');
    assert.equal(wMon.calendarWeekStart, '2026-12-14');

    const wTueBefore = getCurrentTournamentWeekWindow(tueDec15BeforePublish, '2026-12-08');
    assert.equal(wTueBefore.weekStart, '2026-12-07');
    assert.equal(wTueBefore.weekEnd, '2026-12-13');

    // Immediately once BWF publishes Dec 15 official rankings: active week advances to Week 51 (Dec 14–20)
    const wTueAfter = getCurrentTournamentWeekWindow(tueDec15AfterPublish, '2026-12-15');
    assert.equal(wTueAfter.weekStart, '2026-12-14');
    assert.equal(wTueAfter.weekEnd, '2026-12-20');
  });

  it('preserves BWF published Official Points while projecting completed weekend finals into Live Points', () => {
    const floorData = buildFloorResultFromExtranetBreakdown(114167, 10, [
      { tournament: 'World Championships 2026', date: '2026-08-30', round: 'W', points: 14500, counted: true },
      { tournament: 'Indonesia Open 2026', date: '2026-06-07', round: 'W', points: 13500, counted: true },
      { tournament: 'China Open 2026', date: '2026-07-26', round: 'W', points: 13500, counted: true },
      { tournament: 'All England 2026', date: '2026-03-15', round: 'W', points: 12000, counted: true },
      { tournament: 'Malaysia Open 2026', date: '2026-01-11', round: 'W', points: 12000, counted: true },
      { tournament: 'Japan Open 2026', date: '2026-07-19', round: 'W', points: 11000, counted: true },
      { tournament: '2025 BWF World Tour Finals', date: '2025-12-21', round: 'SF', points: 10000, counted: true },
      { tournament: 'Denmark Open 2026', date: '2026-10-18', round: 'RU', points: 9350, counted: true },
      { tournament: 'French Open 2026', date: '2026-10-25', round: 'RU', points: 9350, counted: true },
      { tournament: 'Singapore Open 2026', date: '2026-05-31', round: 'SF', points: 8967, counted: true },
    ]);
    assert.ok(floorData);

    const wtf2026Champion: PlayerTournamentProgress = {
      competitorName: 'Liu Sheng Shu / Tan Ning',
      normalizedKey: 'liushengshutanning',
      tokenKey: 'liu ning sheng shu tan',
      countryName: 'CHN',
      discipline: 'WD',
      tournamentId: 'wtf-2026',
      tournamentName: 'BWF World Tour Finals 2026',
      gradeCode: 'G2L1',
      gradeLabel: 'World Tour Finals',
      roundLabel: 'Champion',
      finishIndex: 0,
      earnedPoints: 14000,
      isStillInTournament: false,
      nextRoundLabel: null,
      nextMatchPoints: null,
      maxTournamentPoints: 14000,
      status: 'Champion',
      matchesWon: 5,
      matchesLost: 0,
      resultUrl: 'https://example.com/wtf-2026',
      bwfResultsUrl: 'https://example.com/wtf-2026',
    };
    const wtf2025Expiring: ExpiringResult = {
      competitorName: 'Liu Shengshu / Tan Ning',
      normalizedKey: 'liushengshutanning',
      tokenKey: 'liu ning shengshu tan',
      discipline: 'WD',
      tournamentName: '2025 BWF World Tour Finals',
      expiringPoints: 10000,
      lastYearFinish: 'Defending Semifinalist',
      resultUrl: 'https://example.com/wtf-2025',
    };

    const proj = computeLiveProjectionForEntry(
      {
        id: 'wd-liu-tan',
        rank: 1,
        name: 'Liu Sheng Shu / Tan Ning',
        countryCode: 'CHN',
        points: 114167,
        tournamentsCount: 10,
        exactTenthBest: floorData.tenthBestFloor,
        exactEleventhBest: floorData.eleventhBestFloor,
        floorData,
        weekStart: '2026-12-07',
        activeTournamentNames: ['BWF World Tour Finals 2026'],
      },
      [wtf2026Champion],
      [wtf2025Expiring],
    );

    // Official Points MUST stay untouched at BWF's published figure; Live Points reflects the completed WTF win
    assert.equal(proj.officialPoints, 114167);
    assert.equal(proj.projectedPoints, 118167);
    assert.equal(proj.projectedDelta, 4000);
    assert.equal(proj.liveActivity?.status, 'Champion');

    const breakdown = buildPlayerLivePointsBreakdown({
      officialPoints: 114167,
      tournamentsCount: 10,
      floorData,
      projection: proj,
      matchedProgress: wtf2026Champion,
      matchedExpiring: wtf2025Expiring,
      weekDisplay: 'Mon, Dec 7 – Sun, Dec 13, 2026',
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13',
      activeTournamentNames: ['BWF World Tour Finals 2026'],
    });
    assert.equal(breakdown.officialPoints, 114167);
    assert.equal(breakdown.livePoints, 118167);
    assert.equal(breakdown.projectedDelta, 4000);
  });
});

describe('Tuesday official BWF publication consistency & no WTF double-counting (Anders Antonsen 93,405 regression)', () => {
  const antonsenDec15Floor = buildFloorResultFromExtranetBreakdown(93405, 16, [
    { tournament: 'BWF World Tour Finals 2026', date: '2026-12-13', round: 'W', points: 14000, counted: true },
    { tournament: 'Indonesia Open 2026', date: '2026-06-07', round: 'RU', points: 10200, counted: true },
    { tournament: 'All England Open 2026', date: '2026-03-15', round: 'SF', points: 9500, counted: true },
    { tournament: 'Malaysia Open 2026', date: '2026-01-11', round: 'SF', points: 9500, counted: true },
    { tournament: 'Denmark Open 2026', date: '2026-10-18', round: 'RU', points: 9350, counted: true },
    { tournament: 'Japan Open 2026', date: '2026-07-19', round: 'SF', points: 7700, counted: true },
    { tournament: 'French Open 2026', date: '2026-10-25', round: 'SF', points: 7700, counted: true },
    { tournament: 'Thomas Cup 2026', date: '2026-05-03', round: 'Team', points: 9555, counted: true },
    { tournament: 'World Championships 2026', date: '2026-08-23', round: 'QF', points: 8200, counted: true },
    { tournament: 'Singapore Open 2026', date: '2026-05-31', round: 'SF', points: 7700, counted: true },
    { tournament: 'China Masters 2026', date: '2026-09-20', round: 'QF', points: 6050, counted: false },
  ]);

  const antonsenWtf2026: PlayerTournamentProgress = {
    competitorName: 'Anders Antonsen',
    normalizedKey: 'andersantonsen',
    tokenKey: 'anders antonsen',
    countryName: 'DEN',
    discipline: 'MS',
    tournamentId: 'wtf-2026',
    tournamentName: 'BWF World Tour Finals 2026',
    gradeCode: 'G2L1',
    gradeLabel: 'BWF World Tour Finals',
    finishIndex: 0,
    roundLabel: 'Champion',
    status: 'Champion',
    earnedPoints: 14000,
    matchesWon: 5,
    matchesLost: 0,
    isStillInTournament: false,
    nextRoundLabel: null,
    nextMatchPoints: null,
    maxTournamentPoints: 14000,
    resultUrl: 'https://en.wikipedia.org/wiki/2026_BWF_World_Tour_Finals',
    bwfResultsUrl: 'https://bwfworldtourfinals.bwfbadminton.com/',
  };

  it('never double-counts BWF World Tour Finals 2026 once Dec 15 official breakdown already includes it (93,405 not 99,705)', () => {
    assert.equal(isProgressAlreadyInOfficialFloor(antonsenWtf2026, antonsenDec15Floor, '2026-12-07'), true);

    const wtf2025Expiring: ExpiringResult = {
      competitorName: 'Anders Antonsen',
      normalizedKey: 'andersantonsen',
      tokenKey: 'anders antonsen',
      discipline: 'MS',
      tournamentName: '2025 BWF World Tour Finals',
      expiringPoints: 8900,
      lastYearFinish: 'Defending Group 3rd',
      resultUrl: 'https://en.wikipedia.org/wiki/2025_BWF_World_Tour_Finals',
    };

    // Even if the stale Week 50 tournament list (2026-12-07) is passed alongside Dec 15 official points (93,405),
    // computeLiveProjectionForEntry and buildPlayerLivePointsBreakdown MUST NOT add +6,300 again (= 99,705).
    const proj = computeLiveProjectionForEntry(
      {
        id: 'ms-anders-antonsen',
        rank: 3,
        name: 'Anders Antonsen',
        countryCode: 'DEN',
        points: 93405,
        tournamentsCount: 16,
        exactTenthBest: antonsenDec15Floor.tenthBestFloor,
        exactEleventhBest: antonsenDec15Floor.eleventhBestFloor,
        floorData: antonsenDec15Floor,
        weekStart: '2026-12-07',
        activeTournamentNames: ['BWF World Tour Finals 2026'],
      },
      [antonsenWtf2026],
      [wtf2025Expiring],
    );

    assert.equal(proj.officialPoints, 93405);
    assert.equal(proj.projectedPoints, 93405);
    assert.equal(proj.projectedDelta, 0);
    assert.equal(proj.earnedThisWeek, 0);
    assert.equal(proj.expiringPoints, 0);
    assert.equal(proj.liveActivity, null);

    const breakdown = buildPlayerLivePointsBreakdown({
      officialPoints: 93405,
      tournamentsCount: 16,
      floorData: antonsenDec15Floor,
      projection: proj,
      matchedProgress: antonsenWtf2026,
      matchedExpiring: wtf2025Expiring,
      weekDisplay: 'Mon, Dec 7 – Sun, Dec 13, 2026',
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13',
      activeTournamentNames: ['BWF World Tour Finals 2026'],
    });
    assert.equal(breakdown.officialPoints, 93405);
    assert.equal(breakdown.livePoints, 93405);
    assert.equal(breakdown.projectedDelta, 0);
    assert.equal(
      breakdown.items.filter((i) => /world tour finals 2026/i.test(i.tournament)).length,
      1,
    );
  });

  it('returns false from isProgressAlreadyInOfficialFloor when only the 2025 edition is in the official floor', () => {
    const floorWith2025Only = buildFloorResultFromExtranetBreakdown(88305, 16, [
      { tournament: 'BWF World Tour Finals 2025', date: '2025-12-21', round: 'Group 3rd', points: 8900, counted: true },
      { tournament: 'Indonesia Open 2026', date: '2026-06-07', round: 'RU', points: 10200, counted: true },
      { tournament: 'All England Open 2026', date: '2026-03-15', round: 'SF', points: 9500, counted: true },
      { tournament: 'Malaysia Open 2026', date: '2026-01-11', round: 'SF', points: 9500, counted: true },
      { tournament: 'Denmark Open 2026', date: '2026-10-18', round: 'RU', points: 9350, counted: true },
      { tournament: 'Japan Open 2026', date: '2026-07-19', round: 'SF', points: 7700, counted: true },
      { tournament: 'French Open 2026', date: '2026-10-25', round: 'SF', points: 7700, counted: true },
      { tournament: 'Thomas Cup 2026', date: '2026-05-03', round: 'Team', points: 9555, counted: true },
      { tournament: 'World Championships 2026', date: '2026-08-23', round: 'QF', points: 8200, counted: true },
      { tournament: 'Singapore Open 2026', date: '2026-05-31', round: 'SF', points: 7700, counted: true },
    ]);

    assert.equal(isProgressAlreadyInOfficialFloor(antonsenWtf2026, floorWith2025Only, '2026-12-07'), false);
  });

  it('detects Tuesday official BWF Extranet publication even when publication date is omitted and BadmintonPeople lags on Dec 8', () => {
    const tuesdayPendingWindow = {
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13',
      calendarWeekStart: '2026-12-14',
      todayIso: '2026-12-15',
    };
    const mondayPendingWindow = {
      ...tuesdayPendingWindow,
      todayIso: '2026-12-14',
    };

    const bpDec8Entries = [
      { name: 'Shi Yu Qi', countryCode: 'CHN', points: 105215 },
      { name: 'Kunlavut Vitidsarn', countryCode: 'THA', points: 96380 },
      { name: 'Anders Antonsen', countryCode: 'DEN', points: 88305 },
      { name: 'Jonatan Christie', countryCode: 'INA', points: 84210 },
      { name: 'Li Shi Feng', countryCode: 'CHN', points: 81400 },
      { name: 'Chou Tien Chen', countryCode: 'TPE', points: 76500 },
    ];
    const extranetDec15Entries = [
      { name: 'Shi Yu Qi', countryCode: 'CHN', points: 108215 },
      { name: 'Kunlavut Vitidsarn', countryCode: 'THA', points: 96380 },
      { name: 'Anders Antonsen', countryCode: 'DEN', points: 93405 },
      { name: 'Jonatan Christie', countryCode: 'INA', points: 87910 },
      { name: 'Li Shi Feng', countryCode: 'CHN', points: 81400 },
      { name: 'Chou Tien Chen', countryCode: 'TPE', points: 76500 },
    ];

    // On Tuesday Dec 15, >= 3 top players diverge from Dec 8 BadmintonPeople -> detects '2026-12-15'
    assert.equal(
      detectOfficialReleaseFromExtranet({
        window: tuesdayPendingWindow,
        extranetAsOfDate: null,
        extranetEntries: extranetDec15Entries,
        bpAsOfDate: '2026-12-08',
        bpEntries: bpDec8Entries,
      }),
      '2026-12-15',
    );

    // On Monday Dec 14, must NOT infer early publication
    assert.equal(
      detectOfficialReleaseFromExtranet({
        window: mondayPendingWindow,
        extranetAsOfDate: null,
        extranetEntries: extranetDec15Entries,
        bpAsOfDate: '2026-12-08',
        bpEntries: bpDec8Entries,
      }),
      null,
    );

    // When Extranet and BadmintonPeople points match (BWF hasn't published yet on Tuesday), returns null
    assert.equal(
      detectOfficialReleaseFromExtranet({
        window: tuesdayPendingWindow,
        extranetAsOfDate: null,
        extranetEntries: bpDec8Entries,
        bpAsOfDate: '2026-12-08',
        bpEntries: bpDec8Entries,
      }),
      null,
    );

    // Breakdown date detector: Tuesday breakdown containing 2026-12-13 proves Dec 15 is published
    assert.equal(
      detectOfficialReleaseFromBreakdownDates(
        [{ date: '2026-12-13' }, { date: '2026-10-18' }],
        tuesdayPendingWindow,
      ),
      '2026-12-15',
    );
    assert.equal(
      detectOfficialReleaseFromBreakdownDates(
        [{ date: '2026-12-13' }, { date: '2026-10-18' }],
        mondayPendingWindow,
      ),
      null,
    );
  });

  it('keeps setOfficialRankingsAsOfDate monotonic so lagging BadmintonPeople never rolls back a newer BWF publication date', () => {
    setOfficialRankingsAsOfDate('2026-12-15');
    assert.equal(getOfficialRankingsAsOfDate(), '2026-12-15');

    // Lagging BadmintonPeople reporting Dec 8 MUST NOT overwrite Dec 15
    setOfficialRankingsAsOfDate('2026-12-08');
    assert.equal(getOfficialRankingsAsOfDate(), '2026-12-15');
  });

  it('derives exact official points (93,405) from BWF Extranet breakdown counted rows even when fallbackOfficialPoints is 0', () => {
    const rawExtranetResponse = {
      results: [
        { tournament_name: 'HSBC BWF World Tour Finals 2026', date: '2026-12-13', result: '1', points: 14000, ranking_calc: 1 },
        { tournament_name: 'Indonesia Open 2026', date: '2026-06-07', result: '2', points: 10200, ranking_calc: 1 },
        { tournament_name: 'All England Open 2026', date: '2026-03-15', result: '3/4', points: 9500, ranking_calc: 1 },
        { tournament_name: 'Malaysia Open 2026', date: '2026-01-11', result: '3/4', points: 9500, ranking_calc: 1 },
        { tournament_name: 'Denmark Open 2026', date: '2026-10-18', result: '2', points: 9350, ranking_calc: 1 },
        { tournament_name: 'Thomas Cup 2026', date: '2026-05-03', result: 'Team', points: 9555, ranking_calc: 1 },
        { tournament_name: 'World Championships 2026', date: '2026-08-23', result: '5/8', points: 8200, ranking_calc: 1 },
        { tournament_name: 'Japan Open 2026', date: '2026-07-19', result: '3/4', points: 7700, ranking_calc: 1 },
        { tournament_name: 'French Open 2026', date: '2026-10-25', result: '3/4', points: 7700, ranking_calc: 1 },
        { tournament_name: 'Singapore Open 2026', date: '2026-05-31', result: '3/4', points: 7700, ranking_calc: 1 },
        { tournament_name: 'Korea Open 2026', date: '2026-09-27', result: '5/8', points: 5040, ranking_calc: 0 },
      ],
    };

    const parsed = parseExtranetRankingBreakdownResponse(
      rawExtranetResponse,
      'MS',
      'Anders Antonsen',
      0,
      11,
    );

    assert.equal(parsed.officialPoints, 93405);
    assert.equal(parsed.tournaments.length, 11);
    assert.equal(parsed.tournaments.filter((t) => t.counted === true).length, 10);
  });

  it('never falls back to BadmintonPeople scraping when computing player 52-week floors', async () => {
    const originalFetch = globalThis.fetch;
    const requestedUrls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      throw new Error(`Unexpected network fetch during floor calculation: ${String(input)}`);
    }) as typeof fetch;

    try {
      const floor = await fetchSinglePlayerFloorWithBreakdown(
        {
          entryId: 'ms-no-bp-test-player',
          name: 'Unindexed Test Player',
          countryCode: 'DEN',
          discipline: 'MS',
          officialPoints: 93405,
          tournamentsCount: 16,
          profileSlug: '/anders-antonsen/',
        },
        '2026-12-14',
      );

      assert.equal(floor.source, 'heuristic');
      assert.equal(
        requestedUrls.filter((u) => u.toLowerCase().includes('badmintonpeople')).length,
        0,
      );
      assert.equal(requestedUrls.length, 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('Strict BWF Extranet official data (no Wikipedia / third-party fallback)', () => {
  it('fails closed with HTTP 503 BWF_EXTRANET_UNAVAILABLE when BWF Extranet is unavailable instead of returning stale Wikipedia data', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('Simulated BWF Extranet 403 / offline');
    }) as typeof fetch;

    try {
      const worldRes = await handleRankings({ discipline: 'WD', mode: 'world', page: 1, pageSize: 25 });
      assert.equal(worldRes.status, 503);
      assert.equal((worldRes.data as Record<string, unknown>).code, 'BWF_EXTRANET_UNAVAILABLE');

      const liveRes = await handleRankings({ discipline: 'WD', mode: 'live', page: 1, pageSize: 25 });
      assert.equal(liveRes.status, 503);
      assert.equal((liveRes.data as Record<string, unknown>).code, 'BWF_EXTRANET_UNAVAILABLE');

      const compareRes = await handleCompare({ discipline: 'WD', playerA: 'Pair A', playerB: 'Pair B' });
      assert.equal(compareRes.status, 503);
      assert.equal((compareRes.data as Record<string, unknown>).code, 'BWF_EXTRANET_UNAVAILABLE');

      const profileRes = await handlePlayerProfile({
        discipline: 'WD',
        name: 'Unindexed Pair',
        countryCode: 'MAS',
      });
      assert.equal(profileRes.status, 503);
      assert.equal((profileRes.data as Record<string, unknown>).code, 'BWF_EXTRANET_UNAVAILABLE');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('returns exact official BWF Extranet points (Anders Antonsen 93,405) with zero Wikipedia/BadmintonPeople sources once synced', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('Offline test environment — must use synced Extranet cache only');
    }) as typeof fetch;

    try {
      const ingest = ingestExtranetRankingsPayload({
        discipline: 'MS',
        mode: 'replace',
        totalCount: 2,
        asOfDate: '2026-12-15',
        weekLabel: 'BWF Official · Dec 15, 2026',
        entries: [
          {
            rank: 1,
            previousRank: 2,
            rankChange: 1,
            name: 'Anders ANTONSEN',
            countryCode: 'DEN',
            points: 93405,
            tournamentsCount: 16,
            playerId: '91554',
          },
          {
            rank: 2,
            previousRank: 1,
            rankChange: -1,
            name: 'Kunlavut VITIDSARN',
            countryCode: 'THA',
            points: 91585,
            tournamentsCount: 18,
            playerId: '64032',
          },
        ],
      });
      assert.equal(ingest.accepted, true);

      const worldRes = await handleRankings({ discipline: 'MS', mode: 'world', page: 1, pageSize: 25 });
      assert.equal(worldRes.status, 200);
      const body = worldRes.data as {
        entries: Array<{ name: string; points: number; rank: number }>;
        sources: Array<{ name: string; url: string }>;
      };
      assert.equal(body.entries.length, 2);
      assert.equal(body.entries[0].rank, 1);
      assert.equal(body.entries[0].points, 93405);
      assert.equal(
        body.sources.some((s) => /wikipedia|badmintonpeople|badonavi/i.test(`${s.name} ${s.url}`)),
        false,
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('purges stale cached breakdowns when fresh official BWF Extranet points replace prior totals and parses human publication dates', () => {
    // Seed an older Dec 8 MS snapshot and cached breakdown (88,305)
    ingestExtranetRankingsPayload({
      discipline: 'MS',
      mode: 'replace',
      totalCount: 1,
      asOfDate: '2026-12-08',
      entries: [
        { rank: 3, previousRank: 3, rankChange: 0, name: 'Anders ANTONSEN', countryCode: 'DEN', points: 88305 },
      ],
    });
    ingestExtranetPlayerBreakdown({
      discipline: 'MS',
      name: 'Anders ANTONSEN',
      countryCode: 'DEN',
      officialPoints: 88305,
      tournamentsCount: 18,
      tournaments: [
        { tournament: 'BWF World Tour Finals 2025', date: '2025-12-21', round: 'Group 3rd', points: 8900, counted: true },
      ],
    });
    assert.ok(getExtranetPlayerFloor('MS', 'Anders ANTONSEN', 'DEN'));

    // Replace with fresh Dec 15 official BWF Extranet points (93,405) -> stale breakdown must be purged
    ingestExtranetRankingsPayload({
      discipline: 'MS',
      mode: 'replace',
      totalCount: 1,
      asOfDate: '2026-12-15',
      entries: [
        { rank: 1, previousRank: 3, rankChange: 2, name: 'Anders ANTONSEN', countryCode: 'DEN', points: 93405 },
      ],
    });
    assert.equal(getExtranetPlayerFloor('MS', 'Anders ANTONSEN', 'DEN'), null);

    // Human-formatted publication date in Extranet response parses cleanly to ISO YYYY-MM-DD
    const parsedTable = parseExtranetRankingTableResponse(
      {
        publication: { date: '15 December 2026', name: 'BWF World Rankings · 15 December 2026' },
        results: {
          data: [
            { rank: 1, rank_previous: 3, player1_name: 'Anders ANTONSEN', country_code: 'DEN', points: 93405 },
          ],
          total: 1,
          last_page: 1,
        },
      },
      'MS',
      1,
      100,
    );
    assert.equal(parsedTable.asOfDate, '2026-12-15');
    assert.equal(parsedTable.entries[0]?.points, 93405);
  });
});

describe('Official BWF World Tour Race to Finals 2027 (strictly BWF Extranet rankId=9)', () => {
  it('detectRaceSeasonStatus keeps non-empty official BWF rankId=9 tables active even in Dec 2026 and marks 0-entry tables awaiting_season', () => {
    assert.equal(WORLD_TOUR_RACE_SEASON_YEAR, 2027);
    assert.equal(EXTRANET_RACE_RANK_ID, 9);

    // Non-empty official BWF rankId=9 table published Dec 15, 2026 (post-2026 Finals cutoff) MUST stay active
    assert.equal(
      detectRaceSeasonStatus({
        entriesCount: 100,
        asOfDate: '2026-12-15',
        weekLabel: 'HSBC Race to Finals · 15 Dec 2026',
        targetYear: 2027,
        now: new Date('2026-12-16T12:00:00Z'),
      }),
      'active',
    );

    // Genuine 0-entry table -> awaiting_season
    assert.equal(
      detectRaceSeasonStatus({
        entriesCount: 0,
        asOfDate: '2026-12-15',
        targetYear: 2027,
        now: new Date('2026-12-16T12:00:00Z'),
      }),
      'awaiting_season',
    );
  });

  it('auto-discovers official BWF rankId=9 catId (47..51 or 6..10) and preserves Dec 15 2026 published 2027 Race entries', async () => {
    clearResolvedRaceCatIds();
    const originalFetch = globalThis.fetch;

    // Case 1: BWF Extranet serves rankId=9 MS on catId=47 (empty on catId=6) with asOfDate=2026-12-15
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const rankId = url.searchParams.get('rankId');
      const catId = url.searchParams.get('catId');
      if (rankId === '9' && catId === '47') {
        return new Response(
          JSON.stringify({
            publication: { date: '2026-12-15', name: 'HSBC BWF World Tour Rankings · 15 Dec 2026' },
            results: {
              data: [
                { rank: 1, rank_previous: 1, player1_name: 'Kiran GEORGE', country_code: 'IND', points: 5500, tournaments: 1 },
                { rank: 2, rank_previous: 4, player1_name: 'Rithvik Sanjeevi SATISH KUMAR', country_code: 'IND', points: 4680, tournaments: 1 },
              ],
              total: 2,
              last_page: 1,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ results: { data: [], total: 0, last_page: 1 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const res47 = await fetchExtranetRaceRankingsForDiscipline('MS', { targetCount: 100 });
      assert.ok(res47);
      assert.equal(res47.seasonStatus, 'active');
      assert.equal(res47.asOfDate, '2026-12-15');
      assert.equal(res47.entries.length, 2);
      assert.equal(res47.entries[0].points, 5500);
      assert.equal(getResolvedRaceCatId('MS'), 47);
      assert.equal(getResolvedRaceCatId('WS'), 48);

      // Case 2: BWF Extranet serves rankId=9 MS on catId=6 (empty on catId=47)
      clearResolvedRaceCatIds();
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        const rankId = url.searchParams.get('rankId');
        const catId = url.searchParams.get('catId');
        if (rankId === '9' && catId === '6') {
          return new Response(
            JSON.stringify({
              publication: { date: '2026-12-15', name: 'HSBC BWF World Tour Rankings · 15 Dec 2026' },
              results: {
                data: [
                  { rank: 1, rank_previous: 2, player1_name: 'Anders ANTONSEN', country_code: 'DEN', points: 11000, tournaments: 2 },
                ],
                total: 1,
                last_page: 1,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({ results: { data: [], total: 0, last_page: 1 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }) as typeof fetch;

      const res6 = await fetchExtranetRaceRankingsForDiscipline('MS', { targetCount: 100 });
      assert.ok(res6);
      assert.equal(res6.seasonStatus, 'active');
      assert.equal(res6.entries.length, 1);
      assert.equal(res6.entries[0].points, 11000);
      assert.equal(getResolvedRaceCatId('MS'), 6);
      assert.equal(getResolvedRaceCatId('XD'), 10);
    } finally {
      clearResolvedRaceCatIds();
      globalThis.fetch = originalFetch;
    }
  });

  it('fails closed with HTTP 503 BWF_EXTRANET_UNAVAILABLE for mode=race when official BWF Extranet is unavailable (never Wikipedia 2026)', async () => {
    clearExtranetRaceRankingsCache('XD');
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('Simulated BWF Extranet 403 / offline');
    }) as typeof fetch;

    try {
      const raceRes = await handleRankings({ discipline: 'XD', mode: 'race', page: 1, pageSize: 25 });
      assert.equal(raceRes.status, 503);
      assert.equal((raceRes.data as Record<string, unknown>).code, 'BWF_EXTRANET_UNAVAILABLE');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('serves official 2027 pre-season state (0 entries, awaiting_season) when BWF Extranet has not opened 2027 Race yet', async () => {
    clearExtranetRaceRankingsCache('MS');
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('Offline test — must use synced Extranet Race cache only');
    }) as typeof fetch;

    try {
      const ingest = ingestExtranetRankingsPayload({
        discipline: 'MS',
        rankingType: 'race',
        mode: 'replace',
        seasonYear: 2027,
        seasonStatus: 'awaiting_season',
        latestPublishedDate: '2026-12-15',
        totalCount: 0,
        asOfDate: '2026-12-15',
        weekLabel: 'Race to BWF World Tour Finals 2027 · Awaiting 2027 Season',
        entries: [],
      });
      assert.equal(ingest.accepted, true);
      assert.equal(ingest.rankingType, 'race');

      const raceRes = await handleRankings({ discipline: 'MS', mode: 'race', page: 1, pageSize: 25 });
      assert.equal(raceRes.status, 200);
      const body = raceRes.data as {
        entries: unknown[];
        totalCount: number;
        weekLabel: string;
        raceMeta?: { seasonYear: number; seasonStatus: string; latestPublishedDate: string | null };
        sources: Array<{ title: string; uri: string }>;
      };
      assert.equal(body.entries.length, 0);
      assert.equal(body.totalCount, 0);
      assert.match(body.weekLabel, /2027/);
      assert.equal(body.raceMeta?.seasonYear, 2027);
      assert.equal(body.raceMeta?.seasonStatus, 'awaiting_season');
      assert.equal(body.raceMeta?.latestPublishedDate, '2026-12-15');
      assert.equal(
        body.sources.some((s) => /wikipedia|badmintonpeople|badonavi/i.test(`${s.title} ${s.uri}`)),
        false,
      );
      assert.ok(body.sources.some((s) => s.uri.includes('bwfbadminton.com/rankings/?id=9')));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('serves active 2027 official BWF Race standings and enforces Top 8 qualification with max 2 per Member Association', async () => {
    clearExtranetRaceRankingsCache('WS');
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('Offline test — must use synced Extranet Race cache only');
    }) as typeof fetch;

    try {
      const sample2027Entries = [
        { rank: 1, previousRank: 1, rankChange: 0, name: 'AN Se Young', countryCode: 'KOR', points: 13500, tournamentsCount: 1 },
        { rank: 2, previousRank: 3, rankChange: 1, name: 'WANG Zhi Yi', countryCode: 'CHN', points: 11500, tournamentsCount: 1 },
        { rank: 3, previousRank: 2, rankChange: -1, name: 'HAN Yue', countryCode: 'CHN', points: 9500, tournamentsCount: 1 },
        { rank: 4, previousRank: 4, rankChange: 0, name: 'CHEN Yu Fei', countryCode: 'CHN', points: 9200, tournamentsCount: 1 }, // 3rd CHN -> ineligible under max-2 rule
        { rank: 5, previousRank: 6, rankChange: 1, name: 'Akane YAMAGUCHI', countryCode: 'JPN', points: 7400, tournamentsCount: 1 },
        { rank: 6, previousRank: 5, rankChange: -1, name: 'Gregoria Mariska TUNJUNG', countryCode: 'INA', points: 7200, tournamentsCount: 1 },
        { rank: 7, previousRank: 8, rankChange: 1, name: 'Pornpawee CHOCHUWONG', countryCode: 'THA', points: 7000, tournamentsCount: 1 },
        { rank: 8, previousRank: 7, rankChange: -1, name: 'Tomoka MIYAZAKI', countryCode: 'JPN', points: 6800, tournamentsCount: 1 },
        { rank: 9, previousRank: 10, rankChange: 1, name: 'Supanida KATETHONG', countryCode: 'THA', points: 6600, tournamentsCount: 1 }, // Qualified as #8 seed!
        { rank: 10, previousRank: 9, rankChange: -1, name: 'Pusarla V. SINDHU', countryCode: 'IND', points: 5400, tournamentsCount: 1 },
      ];

      const ingest = ingestExtranetRankingsPayload({
        discipline: 'WS',
        rankingType: 'race',
        mode: 'replace',
        seasonYear: 2027,
        seasonStatus: 'active',
        latestPublishedDate: '2027-01-19',
        totalCount: sample2027Entries.length,
        asOfDate: '2027-01-19',
        weekLabel: 'HSBC Race to Finals · 19 Jan 2027',
        entries: sample2027Entries,
      });
      assert.equal(ingest.accepted, true);
      assert.equal(ingest.rankingType, 'race');

      const raceRes = await handleRankings({ discipline: 'WS', mode: 'race', page: 1, pageSize: 25 });
      assert.equal(raceRes.status, 200);
      const body = raceRes.data as {
        entries: Array<{ name: string; countryCode: string; points: number; qualified?: boolean; rank: number }>;
        summary: { leader?: { name: string; points: number } | null; eighth?: { name: string; points: number } | null; qualifiedCount: number };
        raceMeta?: { seasonYear: number; seasonStatus: string; latestPublishedDate: string | null };
        sources: Array<{ title: string; uri: string }>;
      };

      assert.equal(body.raceMeta?.seasonYear, 2027);
      assert.equal(body.raceMeta?.seasonStatus, 'active');
      assert.equal(body.entries.length, 10);
      assert.equal(body.summary.leader?.points, 13500);
      assert.equal(body.summary.qualifiedCount, 8);

      // 3rd CHN player (rank 4) MUST NOT be Finals-qualified; rank 9 (THA) fills the 8th Finals slot
      const thirdChn = body.entries.find((e) => e.rank === 4);
      const ninthEntry = body.entries.find((e) => e.rank === 9);
      const tenthEntry = body.entries.find((e) => e.rank === 10);
      assert.equal(thirdChn?.qualified, false);
      assert.equal(ninthEntry?.qualified, true);
      assert.equal(tenthEntry?.qualified, false);
      assert.equal(body.summary.eighth?.points, 6600);

      assert.equal(
        body.sources.some((s) => /wikipedia|badmintonpeople|badonavi/i.test(`${s.title} ${s.uri}`)),
        false,
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('does not treat a prior-week official BWF publication as "Last week" movement (Mon/Tue pre-release or skipped publication week)', () => {
    // Mon Dec 21, 2026: Week 51 (Dec 14–20) is "Last week" awaiting Tue Dec 22 release.
    // Official list from Tue Dec 15 reflects Week 50 (the week BEFORE last) -> MUST return false.
    const monWithPriorAsOf = getCurrentTournamentWeekWindow(
      new Date('2026-12-21T06:30:00Z'),
      '2026-12-15',
    );
    assert.equal(
      isOfficialPublicationForCurrentWeek({
        window: monWithPriorAsOf,
        officialAsOfDate: '2026-12-15',
      }),
      false,
    );

    // Mon Dec 21, 2026 when Extranet omits publication.date (asOfDate = null) -> still false
    const monWithNullAsOf = getCurrentTournamentWeekWindow(
      new Date('2026-12-21T06:30:00Z'),
      null,
    );
    assert.equal(
      isOfficialPublicationForCurrentWeek({
        window: monWithNullAsOf,
        officialAsOfDate: null,
      }),
      false,
    );

    // Tue Dec 22, 2026 06:00 UTC before BWF publishes -> false
    const tuePreRelease = getCurrentTournamentWeekWindow(
      new Date('2026-12-22T06:00:00Z'),
      '2026-12-15',
    );
    assert.equal(
      isOfficialPublicationForCurrentWeek({
        window: tuePreRelease,
        officialAsOfDate: '2026-12-15',
      }),
      false,
    );

    // Tue Dec 22, 2026 AFTER BWF publishes 2026-12-22 official list -> true (now genuinely Last week!)
    const tuePostRelease = getCurrentTournamentWeekWindow(
      new Date('2026-12-22T10:00:00Z'),
      '2026-12-22',
    );
    assert.equal(
      isOfficialPublicationForCurrentWeek({
        window: tuePostRelease,
        officialAsOfDate: '2026-12-22',
      }),
      true,
    );

    // Wed Dec 23, 2026 if BWF skipped/delayed Tue Dec 22 release (still on 2026-12-15) -> false
    const wedSkippedWeek = getCurrentTournamentWeekWindow(
      new Date('2026-12-23T12:00:00Z'),
      '2026-12-15',
    );
    assert.equal(
      isOfficialPublicationForCurrentWeek({
        window: wedSkippedWeek,
        officialAsOfDate: '2026-12-15',
      }),
      false,
    );

    // Wed Dec 23, 2026 with current-week publication (2026-12-22) -> true
    const wedCurrentWeek = getCurrentTournamentWeekWindow(
      new Date('2026-12-23T12:00:00Z'),
      '2026-12-22',
    );
    assert.equal(
      isOfficialPublicationForCurrentWeek({
        window: wedCurrentWeek,
        officialAsOfDate: '2026-12-22',
      }),
      true,
    );
  });

  it('clears previousWeekResult ("Last week") for WD Zi Yu LOW / Noraqilah MAISARAH when official BWF rankings predate the current calendar week', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('Offline test — use synced Extranet cache only');
    }) as typeof fetch;

    try {
      // Build a prior-week Tuesday ISO date (6 days before current calendarWeekStart)
      const currentWin = getCurrentTournamentWeekWindow();
      const calMon = new Date(`${currentWin.calendarWeekStart}T12:00:00Z`);
      calMon.setUTCDate(calMon.getUTCDate() - 6);
      const priorTuesdayIso = calMon.toISOString().slice(0, 10);

      const ingest = ingestExtranetRankingsPayload({
        discipline: 'WD',
        rankingType: 'world',
        mode: 'replace',
        asOfDate: priorTuesdayIso,
        weekLabel: `BWF World Rankings · ${priorTuesdayIso}`,
        totalCount: 2,
        entries: [
          {
            rank: 1,
            previousRank: 1,
            rankChange: 0,
            name: 'LIU Sheng Shu / TAN Ning',
            countryCode: 'CHN',
            points: 105000,
            tournamentsCount: 15,
          },
          {
            rank: 52,
            previousRank: 55,
            rankChange: 3, // Week-before-last movement from priorTuesdayIso publication
            name: 'Zi Yu LOW / Noraqilah MAISARAH',
            countryCode: 'MAS',
            points: 31200,
            tournamentsCount: 11,
          },
        ],
      });
      assert.equal(ingest.accepted, true);

      const [liveRes, worldRes] = await Promise.all([
        handleRankings({ discipline: 'WD', mode: 'live', search: 'Zi Yu LOW', page: 1, pageSize: 25 }),
        handleRankings({ discipline: 'WD', mode: 'world', search: 'Zi Yu LOW', page: 1, pageSize: 25 }),
      ]);

      assert.equal(liveRes.status, 200);
      assert.equal(worldRes.status, 200);

      type RankingRow = {
        name: string;
        points: number;
        rankChange: number;
        previousWeekResult?: { rankChange: number; pointsDelta: number } | null;
      };
      const livePair = ((liveRes.data as { entries: RankingRow[] }).entries ?? []).find((e) =>
        e.name.includes('Zi Yu LOW'),
      );
      const worldPair = ((worldRes.data as { entries: RankingRow[] }).entries ?? []).find((e) =>
        e.name.includes('Zi Yu LOW'),
      );

      assert.ok(livePair, 'Zi Yu LOW / Noraqilah MAISARAH should appear in Live WD rankings');
      assert.ok(worldPair, 'Zi Yu LOW / Noraqilah MAISARAH should appear in Official World WD rankings');

      // Neither mode should show the 2-week-old +3 rank change in the "Last week" column
      assert.equal(livePair.previousWeekResult, null);
      assert.equal(worldPair.previousWeekResult, null);
      assert.equal(livePair.points, 31200);
      assert.equal(worldPair.points, 31200);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});







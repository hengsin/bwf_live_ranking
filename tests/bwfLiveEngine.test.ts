/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyCompletedToFloorData,
  buildFloorResultFromExtranetBreakdown,
  buildPlayerLivePointsBreakdown,
  computeLiveProjectionForEntry,
  evaluateDisciplineProgress,
  inspectFloorExpiringForWeek,
  isPriorTournamentExpiringThisWeek,
  type CurrentWeekTournament,
  type ExpiringResult,
  type ParsedMatch,
  type PlayerFloorResult,
  type PlayerTournamentProgress,
} from '../bwfLiveEngine';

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

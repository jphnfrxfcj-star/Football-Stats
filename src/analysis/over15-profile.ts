const windowSize = 10;

/** Completed league games in team perspective, most recent first, before the target game. */
export function teamProfile(rows: readonly { scored: number; conceded: number }[]) {
  const recent = rows.slice(0, windowSize);
  const firstGoal = recent.findIndex((row) => row.scored > 0);
  return {
    games: recent.length,
    overs: recent.filter((row) => row.scored + row.conceded >= 2).length,
    opponentOnly: recent.filter((row) => row.scored === 0 && row.conceded >= 2).length,
    scoreless: recent.filter((row) => row.scored === 0).length,
    drought: firstGoal < 0 ? recent.length : firstGoal,
    scored: recent.reduce((sum, row) => sum + row.scored, 0),
    conceded: recent.reduce((sum, row) => sum + row.conceded, 0),
    twoPlus: recent.filter((row) => row.scored >= 2).length,
  };
}

type TeamProfile = ReturnType<typeof teamProfile>;

function dependsOnOpponent(team: TeamProfile, opponent: TeamProfile) {
  return team.overs >= 7 && team.opponentOnly * 2 >= team.overs && opponent.twoPlus <= 3;
}

/** Exploratory groups. Only classify when both teams have a full window. */
export function classifyProfile(home: TeamProfile, away: TeamProfile) {
  if (home.games !== windowSize || away.games !== windowSize)
    return { dependent: false, weakPair: false };
  return {
    dependent: dependsOnOpponent(home, away) || dependsOnOpponent(away, home),
    weakPair: [home, away].every((team) => team.scored <= 10 && team.conceded >= 15),
  };
}

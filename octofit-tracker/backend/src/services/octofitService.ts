import mongoose from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!isRecord(input)) throw httpError(400, 'Activity data is required');
  const { userId, teamId, type, minutes } = input;
  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || typeof type !== 'string'
    || typeof minutes !== 'number'
  ) {
    throw httpError(400, 'Valid userId, teamId, type, and minutes are required');
  }
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(teamId)) {
    throw httpError(400, 'Invalid user or team ID');
  }
  if (!type.trim() || !Number.isFinite(minutes) || minutes < 1) {
    throw httpError(400, 'Type and positive minutes are required');
  }
  const [user, team] = await Promise.all([
    User.findById(userId).lean(),
    Team.findById(teamId).lean(),
  ]);
  if (!user) throw httpError(404, 'User not found');
  if (!team) throw httpError(404, 'Team not found');

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!isRecord(input)) throw httpError(400, 'Team data is required');
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const mascot = typeof input.mascot === 'string' ? input.mascot.trim() : '';
  if (!name) throw httpError(400, 'Team name is required');
  const members = Array.isArray(input.members)
    ? input.members.filter((member): member is string => typeof member === 'string' && mongoose.isValidObjectId(member))
    : [];
  try {
    return await Team.create({ name, mascot, members });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) throw httpError(400, error.message);
    throw error;
  }
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate<{ _id: mongoose.Types.ObjectId; totalPoints: number }>([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
  ]);
  const teams = await Team.find({
    _id: { $in: totals.map((entry) => entry._id) },
  }).lean();
  const teamNames = new Map(teams.map((team) => [team._id.toString(), team.name]));
  return totals
    .map((entry) => ({
      teamName: teamNames.get(entry._id.toString()) ?? 'Unknown team',
      totalPoints: entry.totalPoints,
    }))
    .sort((a, b) => b.totalPoints - a.totalPoints)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail.trim().toLowerCase() }).lean();
  if (!user) throw httpError(404, 'User not found');

  const recentActivities = await Activity.find({ user: user._id })
    .sort({ occurredAt: -1 })
    .limit(10)
    .lean();
  const mostRecentFocus = recentActivities.length > 0
    ? (() => {
        const type = recentActivities[0].type.toLowerCase();
        return type === 'run' || type === 'cycle' ? 'endurance' : type === 'strength' ? 'strength' : 'mobility';
      })()
    : undefined;
  const preferredFocus = user.fitnessGoal?.toLowerCase() || mostRecentFocus;
  const workouts = await Workout.find().lean();
  const ordered = [...workouts].sort((a, b) => {
    const aMatch = a.focus.toLowerCase() === preferredFocus ? 1 : 0;
    const bMatch = b.focus.toLowerCase() === preferredFocus ? 1 : 0;
    return bMatch - aMatch;
  });

  return ordered.map((workout) => {
    const matchesGoal = workout.focus.toLowerCase() === user.fitnessGoal?.toLowerCase();
    const reason = matchesGoal
      ? `Matches your ${user.fitnessGoal} fitness goal`
      : mostRecentFocus && workout.focus.toLowerCase() === mostRecentFocus
        ? `Based on your recent ${recentActivities[0].type} activity`
        : 'Recommended from your current activity plan';
    return { ...workout, reason };
  });
}

export { User };

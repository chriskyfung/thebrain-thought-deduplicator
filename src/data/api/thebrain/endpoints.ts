import type { createTheBrainClient } from './client.js';

export interface TheBrainEndpoints {
  getAppState: ReturnType<typeof createTheBrainClient>['getAppState'];
  openBrain: ReturnType<typeof createTheBrainClient>['openBrain'];
  activateThought: ReturnType<typeof createTheBrainClient>['activateThought'];
  fetchBrains: ReturnType<typeof createTheBrainClient>['fetchBrains'];
  fetchThoughtGraph: ReturnType<typeof createTheBrainClient>['fetchThoughtGraph'];
  fetchThoughtNote: ReturnType<typeof createTheBrainClient>['fetchThoughtNote'];
  searchThoughts: ReturnType<typeof createTheBrainClient>['searchThoughts'];
  deleteThought: ReturnType<typeof createTheBrainClient>['deleteThought'];
}

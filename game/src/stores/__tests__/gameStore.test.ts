import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useGameStore } from '../gameStore';
import type { Duel, VoteResult } from '@/types/game';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Mock analytics (fire-and-forget, no need to verify)
vi.mock('@/lib/analytics', () => ({
  trackVote: vi.fn(),
  trackProfile: vi.fn(),
  trackCategoryChange: vi.fn(),
}));

// Helper: mock a successful duel response
function mockDuelResponse(duel: Partial<Duel> = {}) {
  const defaultDuel: Duel = {
    elementA: { id: 'a1', texte: 'Test A', categorie: 'sexe' },
    elementB: { id: 'b1', texte: 'Test B', categorie: 'quotidien' },
    ...duel,
  };
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ data: defaultDuel }),
  });
  return defaultDuel;
}

// Helper: mock a vote response
function mockVoteResponse(result: Partial<VoteResult> = {}) {
  const defaultResult: VoteResult = {
    winner: { id: 'a1', percentage: 65, participations: 10, rank: 1, totalElements: 40 },
    loser: { id: 'b1', percentage: 35, participations: 10, rank: 20, totalElements: 40 },
    streak: { matched: true, current: 1 },
    ...result,
  };
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ data: defaultResult }),
  });
  return defaultResult;
}

describe('gameStore', () => {
  beforeEach(() => {
    // Reset store to initial state
    useGameStore.setState({
      profile: null,
      hasProfile: false,
      currentDuel: null,
      nextDuel: null,
      isLoadingDuel: false,
      lastResult: null,
      showingResult: false,
      duelHistory: [],
      streak: 0,
      streakEmoji: '',
      duelCount: 0,
      allDuelsExhausted: false,
      error: null,
      gameMode: { mode: 'thematique', category: 'quotidien' },
    });
    mockFetch.mockReset();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ─── Profile Management ────────────────────────────────────

  describe('profile management', () => {
    it('should set profile and update state', () => {
      const store = useGameStore.getState();
      store.setProfile({ sex: 'homme', age: '19-22' });

      const state = useGameStore.getState();
      expect(state.hasProfile).toBe(true);
      expect(state.profile).toEqual({ sex: 'homme', age: '19-22' });
      expect(state.streak).toBe(0);
      expect(state.duelCount).toBe(0);
    });

    it('should clear profile and reset all game state', () => {
      const store = useGameStore.getState();
      store.setProfile({ sex: 'femme', age: '23-26' });

      // Set some game state
      useGameStore.setState({ streak: 5, duelCount: 10 });

      store.clearProfile();
      const state = useGameStore.getState();
      expect(state.hasProfile).toBe(false);
      expect(state.profile).toBeNull();
      expect(state.currentDuel).toBeNull();
      expect(state.streak).toBe(0);
      expect(state.duelCount).toBe(0);
    });

    it('should initialize from localStorage session', () => {
      // Simulate a stored session
      localStorage.setItem('rog_session', JSON.stringify({
        profile: { sex: 'homme', age: '27plus' },
        seenDuels: [],
        streak: 3,
        duelCount: 7,
      }));

      const store = useGameStore.getState();
      store.initializeFromStorage();

      const state = useGameStore.getState();
      expect(state.hasProfile).toBe(true);
      expect(state.profile).toEqual({ sex: 'homme', age: '27plus' });
      expect(state.streak).toBe(3);
      expect(state.duelCount).toBe(0);
    });

    it('should handle missing session gracefully', () => {
      const store = useGameStore.getState();
      store.initializeFromStorage();

      const state = useGameStore.getState();
      expect(state.hasProfile).toBe(false);
      expect(state.profile).toBeNull();
    });
  });

  // ─── Duel Fetching ─────────────────────────────────────────

  describe('fetchNextDuel', () => {
    it('should fetch first duel and set as currentDuel', async () => {
      const duel = mockDuelResponse();

      const store = useGameStore.getState();
      await store.fetchNextDuel();

      const state = useGameStore.getState();
      expect(state.currentDuel).toEqual(duel);
      expect(state.isLoadingDuel).toBe(false);
    });

    it('should preload second duel as nextDuel', async () => {
      const duel1 = mockDuelResponse();
      const duel2 = mockDuelResponse({
        elementA: { id: 'a2', texte: 'Test A2', categorie: 'quotidien' },
        elementB: { id: 'b2', texte: 'Test B2', categorie: 'quotidien' },
      });

      const store = useGameStore.getState();
      await store.fetchNextDuel(); // Sets currentDuel
      await store.fetchNextDuel(); // Sets nextDuel

      const state = useGameStore.getState();
      expect(state.currentDuel).toEqual(duel1);
      expect(state.nextDuel).toEqual(duel2);
    });

    it('should not fetch when already loading', async () => {
      useGameStore.setState({ isLoadingDuel: true });

      const store = useGameStore.getState();
      await store.fetchNextDuel();

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should not fetch when all duels exhausted', async () => {
      useGameStore.setState({ allDuelsExhausted: true });

      const store = useGameStore.getState();
      await store.fetchNextDuel();

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should set allDuelsExhausted on exhaustion response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: { code: 'ALL_DUELS_EXHAUSTED', message: 'No more duels' } }),
      });

      const store = useGameStore.getState();
      await store.fetchNextDuel();

      const state = useGameStore.getState();
      expect(state.allDuelsExhausted).toBe(true);
      expect(state.isLoadingDuel).toBe(false);
    });

    it('should set error on fetch failure', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: { code: 'SERVER_ERROR', message: 'Internal error' } }),
      });

      const store = useGameStore.getState();
      await store.fetchNextDuel();

      const state = useGameStore.getState();
      expect(state.error).toBe('Internal error');
      expect(state.isLoadingDuel).toBe(false);
    });

    it('should pass category param for thematique mode', async () => {
      useGameStore.setState({ gameMode: { mode: 'thematique', category: 'sexe' } });
      mockDuelResponse();

      const store = useGameStore.getState();
      await store.fetchNextDuel();

      const fetchUrl = mockFetch.mock.calls[0][0] as string;
      expect(fetchUrl).toContain('category=sexe');
    });

    it('should not pass category param for default mode', async () => {
      useGameStore.setState({ gameMode: { mode: 'default', category: null } });
      mockDuelResponse();

      const store = useGameStore.getState();
      await store.fetchNextDuel();

      const fetchUrl = mockFetch.mock.calls[0][0] as string;
      expect(fetchUrl).not.toContain('category=');
    });

    it('should handle network error gracefully', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const store = useGameStore.getState();
      await store.fetchNextDuel();

      const state = useGameStore.getState();
      expect(state.error).toBe('Network error');
      expect(state.isLoadingDuel).toBe(false);
    });

    it('should handle AbortError silently', async () => {
      const abortError = new DOMException('The operation was aborted', 'AbortError');
      mockFetch.mockRejectedValueOnce(abortError);

      const store = useGameStore.getState();
      await store.fetchNextDuel();

      const state = useGameStore.getState();
      expect(state.error).toBeNull();
      expect(state.isLoadingDuel).toBe(false);
    });
  });

  // ─── Vote Submission ───────────────────────────────────────

  describe('submitVote', () => {
    it('should show optimistic result immediately', async () => {
      useGameStore.setState({
        profile: { sex: 'homme', age: '19-22' },
        hasProfile: true,
        currentDuel: {
          elementA: { id: 'a1', texte: 'A', categorie: 'sexe' },
          elementB: { id: 'b1', texte: 'B', categorie: 'quotidien' },
        },
      });

      mockVoteResponse();

      const store = useGameStore.getState();
      // Don't await — check optimistic state first
      const promise = store.submitVote('a1', 'b1');

      // After sync part, state should show result
      const state = useGameStore.getState();
      expect(state.showingResult).toBe(true);
      expect(state.lastResult?.isOptimistic).toBe(true);

      await promise;
    });

    it('should update with real API data after resolve', async () => {
      useGameStore.setState({
        profile: { sex: 'femme', age: '23-26' },
        hasProfile: true,
        currentDuel: {
          elementA: { id: 'a1', texte: 'A', categorie: 'sexe' },
          elementB: { id: 'b1', texte: 'B', categorie: 'quotidien' },
        },
      });

      mockVoteResponse({
        winner: { id: 'a1', percentage: 72, participations: 50, rank: 3, totalElements: 40 },
      });

      const store = useGameStore.getState();
      await store.submitVote('a1', 'b1');

      const state = useGameStore.getState();
      expect(state.lastResult?.winner.percentage).toBe(72);
      expect(state.lastResult?.isOptimistic).toBeUndefined();
    });

    it('should not submit without profile', async () => {
      useGameStore.setState({ profile: null, currentDuel: null });

      const store = useGameStore.getState();
      await store.submitVote('a1', 'b1');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should not submit without current duel', async () => {
      useGameStore.setState({
        profile: { sex: 'homme', age: '19-22' },
        hasProfile: true,
        currentDuel: null,
      });

      const store = useGameStore.getState();
      await store.submitVote('a1', 'b1');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should increment duelCount', async () => {
      useGameStore.setState({
        profile: { sex: 'homme', age: '19-22' },
        hasProfile: true,
        currentDuel: {
          elementA: { id: 'a1', texte: 'A', categorie: 'sexe' },
          elementB: { id: 'b1', texte: 'B', categorie: 'quotidien' },
        },
        duelCount: 5,
      });

      mockVoteResponse();

      const store = useGameStore.getState();
      await store.submitVote('a1', 'b1');

      expect(useGameStore.getState().duelCount).toBe(6);
    });

    it('should keep optimistic result on API error', async () => {
      useGameStore.setState({
        profile: { sex: 'homme', age: '19-22' },
        hasProfile: true,
        currentDuel: {
          elementA: { id: 'a1', texte: 'A', categorie: 'sexe' },
          elementB: { id: 'b1', texte: 'B', categorie: 'quotidien' },
        },
      });

      // Vote fails
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: { message: 'Server error' } }),
      });
      // Repli : le duel d'après est demandé à part.
      mockDuelResponse({ elementA: { id: 'a9', texte: 'A9', categorie: 'quotidien' } });

      const store = useGameStore.getState();
      await store.submitVote('a1', 'b1');
      await vi.waitFor(() => expect(useGameStore.getState().nextDuel?.elementA.id).toBe('a9'));

      const state = useGameStore.getState();
      // Should still show result (optimistic), no error set
      expect(state.showingResult).toBe(true);
      expect(state.error).toBeNull();
      expect(String(mockFetch.mock.calls[1][0])).toMatch(/^\/api\/duel/);
    });

    // Une requête par duel au lieu de deux (Vercel facture chaque requête).
    it('demande le duel d’après avec le vote, en une seule requête', async () => {
      useGameStore.setState({
        profile: { sex: 'homme', age: '19-22' },
        hasProfile: true,
        currentDuel: {
          elementA: { id: 'a1', texte: 'A', categorie: 'sexe' },
          elementB: { id: 'b1', texte: 'B', categorie: 'quotidien' },
        },
      });
      const suivant = {
        elementA: { id: 'a2', texte: 'A2', categorie: 'quotidien' },
        elementB: { id: 'b2', texte: 'B2', categorie: 'quotidien' },
        allExhausted: false,
      };
      const resultat = mockVoteResponse();
      mockFetch.mockReset();
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ data: { ...resultat, suivant } }) });

      await useGameStore.getState().submitVote('a1', 'b1');

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0];
      expect(url).toBe('/api/vote');
      const corps = JSON.parse(init.body);
      expect(typeof corps.suivant).toBe('string');
      expect(new URLSearchParams(corps.suivant).get('age')).toBe('19-22');

      const state = useGameStore.getState();
      expect(state.nextDuel?.elementA.id).toBe('a2');
      // Le duel d'après n'a rien à faire dans le résultat affiché.
      expect(state.lastResult).not.toHaveProperty('suivant');
      expect(state.lastResult?.winner.percentage).toBe(65);

      // Passer au duel d'après ne déclenche aucune requête.
      useGameStore.getState().showNextDuel();
      expect(useGameStore.getState().currentDuel?.elementA.id).toBe('a2');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('attend le duel rapporté par le vote quand le joueur passe avant la réponse', async () => {
      useGameStore.setState({
        profile: { sex: 'homme', age: '19-22' },
        hasProfile: true,
        currentDuel: {
          elementA: { id: 'a1', texte: 'A', categorie: 'sexe' },
          elementB: { id: 'b1', texte: 'B', categorie: 'quotidien' },
        },
      });
      let repondre: (v: unknown) => void = () => {};
      mockFetch.mockReturnValueOnce(new Promise((r) => { repondre = r; }));

      const vote = useGameStore.getState().submitVote('a1', 'b1');
      useGameStore.getState().showNextDuel();

      // Pas de seconde requête : on attend celle du vote.
      expect(useGameStore.getState().currentDuel).toBeNull();
      expect(useGameStore.getState().isLoadingDuel).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      repondre({
        ok: true,
        json: async () => ({ data: {
          winner: { id: 'a1', percentage: 60, participations: 3 },
          loser: { id: 'b1', percentage: 40, participations: 3 },
          streak: { matched: true, current: 1 },
          suivant: {
            elementA: { id: 'a3', texte: 'A3', categorie: 'quotidien' },
            elementB: { id: 'b3', texte: 'B3', categorie: 'quotidien' },
            allExhausted: false,
          },
        } }),
      });
      await vote;

      const state = useGameStore.getState();
      expect(state.currentDuel?.elementA.id).toBe('a3');
      expect(state.isLoadingDuel).toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  // ─── Show Next Duel ────────────────────────────────────────

  describe('showNextDuel', () => {
    it('should promote nextDuel to currentDuel', () => {
      const nextDuel: Duel = {
        elementA: { id: 'a2', texte: 'A2', categorie: 'quotidien' },
          elementB: { id: 'b2', texte: 'B2', categorie: 'quotidien' },
      };

      useGameStore.setState({
        currentDuel: {
          elementA: { id: 'a1', texte: 'A', categorie: 'sexe' },
          elementB: { id: 'b1', texte: 'B', categorie: 'quotidien' },
        },
        nextDuel,
        lastResult: {
          winner: { id: 'a1', percentage: 60, participations: 10 },
          loser: { id: 'b1', percentage: 40, participations: 10 },
          streak: { matched: true, current: 1 },
        },
        showingResult: true,
      });

      const store = useGameStore.getState();
      store.showNextDuel();

      const state = useGameStore.getState();
      expect(state.currentDuel).toEqual(nextDuel);
      // Plus de préchargement ici : le duel d'après viendra avec le vote.
      expect(mockFetch).not.toHaveBeenCalled();
      expect(state.nextDuel).toBeNull();
      expect(state.lastResult).toBeNull();
      expect(state.showingResult).toBe(false);
    });

    it('should push current duel to history', () => {
      const currentDuel: Duel = {
        elementA: { id: 'a1', texte: 'A', categorie: 'sexe' },
        elementB: { id: 'b1', texte: 'B', categorie: 'quotidien' },
      };
      const lastResult: VoteResult = {
        winner: { id: 'a1', percentage: 60, participations: 10 },
        loser: { id: 'b1', percentage: 40, participations: 10 },
        streak: { matched: true, current: 1 },
      };

      useGameStore.setState({
        currentDuel,
        nextDuel: {
          elementA: { id: 'a2', texte: 'A2', categorie: 'quotidien' },
          elementB: { id: 'b2', texte: 'B2', categorie: 'quotidien' },
        },
        lastResult,
        showingResult: true,
        duelHistory: [],
      });

      mockDuelResponse();

      const store = useGameStore.getState();
      store.showNextDuel();

      const state = useGameStore.getState();
      expect(state.duelHistory).toHaveLength(1);
      expect(state.duelHistory[0].duel).toEqual(currentDuel);
      expect(state.duelHistory[0].result).toEqual(lastResult);
    });

    it('should limit history to MAX_HISTORY (10)', () => {
      // Pre-fill with 10 entries
      const history = Array.from({ length: 10 }, (_, i) => ({
        duel: {
          elementA: { id: `a${i}`, texte: `A${i}`, categorie: 'sexe' as const },
          elementB: { id: `b${i}`, texte: `B${i}`, categorie: 'quotidien' as const },
        },
        result: {
          winner: { id: `a${i}`, percentage: 50, participations: 1 },
          loser: { id: `b${i}`, percentage: 50, participations: 1 },
          streak: { matched: true, current: 1 },
        },
      }));

      useGameStore.setState({
        currentDuel: {
          elementA: { id: 'new-a', texte: 'New A', categorie: 'quotidien' },
          elementB: { id: 'new-b', texte: 'New B', categorie: 'quotidien' },
        },
        nextDuel: {
          elementA: { id: 'next-a', texte: 'Next A', categorie: 'sexe' },
          elementB: { id: 'next-b', texte: 'Next B', categorie: 'quotidien' },
        },
        lastResult: {
          winner: { id: 'new-a', percentage: 50, participations: 1 },
          loser: { id: 'new-b', percentage: 50, participations: 1 },
          streak: { matched: true, current: 1 },
        },
        showingResult: true,
        duelHistory: history,
      });

      mockDuelResponse();

      const store = useGameStore.getState();
      store.showNextDuel();

      const state = useGameStore.getState();
      expect(state.duelHistory).toHaveLength(10);
      // Oldest entry should have been shifted out
      expect(state.duelHistory[0].duel.elementA.id).toBe('a1');
      expect(state.duelHistory[9].duel.elementA.id).toBe('new-a');
    });
  });

  // ─── Game Mode ─────────────────────────────────────────────

  describe('setGameMode', () => {
    it('should update game mode and reset duels', async () => {
      mockDuelResponse();
      mockDuelResponse();

      const store = useGameStore.getState();
      await store.setGameMode({ mode: 'default', category: null });

      const state = useGameStore.getState();
      expect(state.gameMode).toEqual({ mode: 'default', category: null });
    });

    it('should not re-fetch if mode unchanged', async () => {
      useGameStore.setState({ gameMode: { mode: 'thematique', category: 'quotidien' } });

      const store = useGameStore.getState();
      await store.setGameMode({ mode: 'thematique', category: 'quotidien' });

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should reset allDuelsExhausted when switching mode', async () => {
      useGameStore.setState({ allDuelsExhausted: true });
      mockDuelResponse();
      mockDuelResponse();

      const store = useGameStore.getState();
      await store.setGameMode({ mode: 'default', category: null });

      const state = useGameStore.getState();
      expect(state.allDuelsExhausted).toBe(false);
    });
  });

  // ─── Reset & Error ─────────────────────────────────────────

  describe('resetGame', () => {
    it('should reset all state to defaults', () => {
      useGameStore.setState({
        profile: { sex: 'homme', age: '19-22' },
        hasProfile: true,
        currentDuel: {
          elementA: { id: 'a1', texte: 'A', categorie: 'sexe' },
          elementB: { id: 'b1', texte: 'B', categorie: 'quotidien' },
        },
        streak: 5,
        duelCount: 10,
        error: 'some error',
      });

      const store = useGameStore.getState();
      store.resetGame();

      const state = useGameStore.getState();
      expect(state.profile).toBeNull();
      expect(state.hasProfile).toBe(false);
      expect(state.currentDuel).toBeNull();
      expect(state.streak).toBe(0);
      expect(state.duelCount).toBe(0);
      expect(state.error).toBeNull();
    });
  });

  describe('clearError', () => {
    it('should clear error', () => {
      useGameStore.setState({ error: 'test error' });

      const store = useGameStore.getState();
      store.clearError();

      expect(useGameStore.getState().error).toBeNull();
    });
  });
});

import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, AuthUser } from '../models/domain.models';
import { ToastService } from '../services/toast.service';

interface TokenEnvelope {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  expiresAt?: number;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  initialized: boolean;
  loading: boolean;
  error: string | null;
}

const TOKEN_STORAGE_KEY = 'devmeet_angular_tokens';
const PKCE_VERIFIER_KEY = 'devmeet_pkce_verifier';
const PKCE_RETURN_KEY = 'devmeet_pkce_return';

const initialState: AuthState = {
  user: null,
  accessToken: null,
  refreshToken: null,
  expiresAt: null,
  initialized: false,
  loading: false,
  error: null,
};

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createPkceChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

function generateVerifier(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => {
    const roles = computed(() =>
      (store.user()?.roles ?? []).map((r) => r.toLowerCase()),
    );
    return {
      isAuthenticated: computed(() => !!store.user()),
      roles,
      isAdmin: computed(() => roles().includes('admin')),
      isOrganizer: computed(
        () => roles().includes('organizer') || roles().includes('admin'),
      ),
      isModerator: computed(
        () => roles().includes('moderator') || roles().includes('admin'),
      ),
      primaryRole: computed(() => {
        const list = store.user()?.roles ?? [];
        if (list.some((r) => r.toLowerCase() === 'admin')) return 'Admin';
        if (list.some((r) => r.toLowerCase() === 'organizer')) return 'Organizer';
        if (list.some((r) => r.toLowerCase() === 'moderator')) return 'Moderator';
        return 'Member';
      }),
    };
  }),
  withMethods((store) => {
    const http = inject(HttpClient);
    const router = inject(Router);
    const toast = inject(ToastService);

    const persistTokens = (tokens: TokenEnvelope | null) => {
      try {
        if (!tokens) {
          sessionStorage.removeItem(TOKEN_STORAGE_KEY);
          return;
        }
        const expiresAt =
          tokens.expiresAt ?? Date.now() + (tokens.expires_in ?? 300) * 1000;
        sessionStorage.setItem(
          TOKEN_STORAGE_KEY,
          JSON.stringify({ ...tokens, expiresAt }),
        );
      } catch {
        // Ignore storage errors
      }
    };

    const readStoredTokens = (): TokenEnvelope | null => {
      try {
        const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as TokenEnvelope;
      } catch {
        return null;
      }
    };

    const fetchCurrentUser = async (): Promise<AuthUser | null> => {
      try {
        const res = await firstValueFrom(
          http.get<ApiResponse<AuthUser>>(`${environment.apiUrl}/account`),
        );
        const user = res.data ?? null;
        if (user) {
          patchState(store, {
            user: { ...user, roles: user.roles ?? ['User'] },
            initialized: true,
            loading: false,
            error: null,
          });
        }
        return user;
      } catch {
        return null;
      }
    };

    const refreshSession = async (): Promise<boolean> => {
      const rt = store.refreshToken() ?? readStoredTokens()?.refresh_token;
      if (!rt) return false;
      try {
        const body = new HttpParams()
          .set('grant_type', 'refresh_token')
          .set('client_id', environment.keycloakClientId)
          .set('refresh_token', rt);
        const tokens = await firstValueFrom(
          http.post<TokenEnvelope>(
            `${environment.keycloakIssuer}/protocol/openid-connect/token`,
            body.toString(),
            {
              headers: new HttpHeaders({
                'Content-Type': 'application/x-www-form-urlencoded',
              }),
            },
          ),
        );
        const expiresAt = Date.now() + (tokens.expires_in ?? 300) * 1000;
        patchState(store, {
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token ?? rt,
          expiresAt,
        });
        persistTokens({ ...tokens, expiresAt });
        return true;
      } catch {
        return false;
      }
    };

    return {
      async hydrate(): Promise<void> {
        const stored = readStoredTokens();
        if (stored?.access_token) {
          patchState(store, {
            accessToken: stored.access_token,
            refreshToken: stored.refresh_token ?? null,
            expiresAt: stored.expiresAt ?? null,
          });
          if (stored.expiresAt && stored.expiresAt < Date.now() + 15_000) {
            await refreshSession();
          }
          const user = await fetchCurrentUser();
          if (user) return;
          persistTokens(null);
          patchState(store, {
            user: null,
            accessToken: null,
            refreshToken: null,
            expiresAt: null,
            initialized: true,
          });
          return;
        }
        patchState(store, { initialized: true });
      },

      async loginWithCredentials(emailOrUsername: string, password: string): Promise<boolean> {
        patchState(store, { loading: true, error: null });
        try {
          let tokens: TokenEnvelope;
          if (environment.authMode === 'demo') {
            tokens = await firstValueFrom(
              http.post<TokenEnvelope>(`${environment.apiUrl}/auth/demo-token`, {
                emailOrUsername: emailOrUsername.trim(),
                password,
              }),
            );
          } else {
            const body = new HttpParams()
              .set('grant_type', 'password')
              .set('client_id', environment.keycloakClientId)
              .set('username', emailOrUsername.trim())
              .set('password', password)
              .set('scope', 'openid profile email');

            tokens = await firstValueFrom(
              http.post<TokenEnvelope>(
                `${environment.keycloakIssuer}/protocol/openid-connect/token`,
                body.toString(),
                {
                  headers: new HttpHeaders({
                    'Content-Type': 'application/x-www-form-urlencoded',
                  }),
                },
              ),
            );
          }

          const expiresAt = Date.now() + (tokens.expires_in ?? 300) * 1000;
          patchState(store, {
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token ?? null,
            expiresAt,
          });
          persistTokens({ ...tokens, expiresAt });

          const user = await fetchCurrentUser();
          if (!user) {
            throw new Error('Signed in, but failed to sync DevMeet account.');
          }
          toast.success(`Welcome back, ${user.displayName}`);
          return true;
        } catch (err: unknown) {
          const msg =
            (err as { error?: { error_description?: string; message?: string } })?.error
              ?.error_description ||
            (err as { error?: { message?: string } })?.error?.message ||
            (environment.authMode === 'demo'
              ? 'Invalid demo credentials or API server is waking up. Please try again.'
              : 'Invalid credentials or Keycloak server is offline.');
          patchState(store, { loading: false, error: msg });
          toast.error(msg, 'Sign In Failed');
          return false;
        }
      },

      async loginWithKeycloakPkce(returnTo = '/activities'): Promise<void> {
        const verifier = generateVerifier();
        const challenge = await createPkceChallenge(verifier);
        const state = generateVerifier();
        sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
        sessionStorage.setItem(PKCE_RETURN_KEY, returnTo);

        const redirectUri = `${window.location.origin}/auth/callback`;
        const params = new URLSearchParams({
          client_id: environment.keycloakClientId,
          response_type: 'code',
          scope: 'openid profile email',
          redirect_uri: redirectUri,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          state,
        });

        window.location.href = `${environment.keycloakIssuer}/protocol/openid-connect/auth?${params.toString()}`;
      },

      async completePkceCallback(code: string): Promise<string> {
        const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
        const returnTo = sessionStorage.getItem(PKCE_RETURN_KEY) || '/activities';
        sessionStorage.removeItem(PKCE_VERIFIER_KEY);
        sessionStorage.removeItem(PKCE_RETURN_KEY);

        if (!verifier) {
          patchState(store, { error: 'Missing PKCE verifier. Please sign in again.' });
          return '/login';
        }

        patchState(store, { loading: true, error: null });
        try {
          const body = new HttpParams()
            .set('grant_type', 'authorization_code')
            .set('client_id', environment.keycloakClientId)
            .set('code', code)
            .set('code_verifier', verifier)
            .set('redirect_uri', `${window.location.origin}/auth/callback`);

          const tokens = await firstValueFrom(
            http.post<TokenEnvelope>(
              `${environment.keycloakIssuer}/protocol/openid-connect/token`,
              body.toString(),
              {
                headers: new HttpHeaders({
                  'Content-Type': 'application/x-www-form-urlencoded',
                }),
              },
            ),
          );

          const expiresAt = Date.now() + (tokens.expires_in ?? 300) * 1000;
          patchState(store, {
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token ?? null,
            expiresAt,
          });
          persistTokens({ ...tokens, expiresAt });

          await fetchCurrentUser();
          return returnTo;
        } catch {
          patchState(store, {
            loading: false,
            error: 'Could not complete OIDC sign-in callback.',
          });
          return '/login';
        }
      },

      async refreshUser(): Promise<void> {
        if (store.accessToken()) {
          await fetchCurrentUser();
        }
      },

      async ensureValidToken(): Promise<string | null> {
        const token = store.accessToken();
        if (!token) return null;
        const expiresAt = store.expiresAt();
        if (expiresAt && expiresAt < Date.now() + 20_000) {
          const refreshed = await refreshSession();
          if (!refreshed) return token;
        }
        return store.accessToken();
      },

      logout(): void {
        persistTokens(null);
        patchState(store, {
          user: null,
          accessToken: null,
          refreshToken: null,
          expiresAt: null,
          error: null,
          initialized: true,
        });
        toast.info('You have been signed out.');
        router.navigateByUrl('/');
      },

      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
  withHooks({
    onInit(store) {
      store.hydrate();
    },
  }),
);

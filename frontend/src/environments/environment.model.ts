export interface AppEnvironment {
  production: boolean;
  apiUrl: string;
  hubUrl: string;
  authMode: 'keycloak' | 'demo';
  keycloakIssuer: string;
  keycloakClientId: string;
}

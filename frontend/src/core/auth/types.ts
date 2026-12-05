export interface AuthUser {
  id: string;
  displayName: string;
  username: string;
  image?: string | null;
  roles?: string[];
}

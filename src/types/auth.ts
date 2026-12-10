export type UserRole = 'admin' | 'repartidor';

export interface AuthProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export function isValidUserRole(value: unknown): value is UserRole {
  return value === 'admin' || value === 'repartidor';
}

export function getHomeRouteForRole(role: UserRole): string {
  return role === 'admin' ? '/admin' : '/reparto';
}

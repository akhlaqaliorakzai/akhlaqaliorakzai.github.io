export type Role = "creator" | "brand" | "admin";

export interface Session {
  id: string;
  email: string;
  role: Role;
}

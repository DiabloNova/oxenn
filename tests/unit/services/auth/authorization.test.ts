import { describe, expect, it } from "vitest";
import type { User } from "@/types/auth";
import { assertWorkspaceUser, AuthorizationError } from "@/services/auth/authorization";

describe("Workspace user authorization contract", () => {
  const baseUser: User = {
    id: "user-1",
    name: "Test User",
    email: "user@example.com",
    role: "workspace_admin",
    workspaceId: "workspace-1",
  };

  it("narrows a provisioned user to a WorkspaceUser", () => {
    const result = assertWorkspaceUser(baseUser);

    expect(result).toBe(baseUser);
    expect(result.workspaceId).toBe("workspace-1");
    expect(result.role).toBe("workspace_admin");
  });

  it("returns 401 when no authenticated user is present", () => {
    try {
      assertWorkspaceUser(null);
      throw new Error("Expected assertion to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(AuthorizationError);
      expect((error as AuthorizationError).statusCode).toBe(401);
    }
  });

  it("returns 409 for a valid user-only session without a Workspace", () => {
    const userOnly: User = { ...baseUser, workspaceId: null, role: null };

    try {
      assertWorkspaceUser(userOnly);
      throw new Error("Expected assertion to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(AuthorizationError);
      expect((error as AuthorizationError).statusCode).toBe(409);
    }
  });

  it("rejects a Workspace identity with an invalid role", () => {
    const invalidRole = { ...baseUser, role: "unknown" } as unknown as User;

    try {
      assertWorkspaceUser(invalidRole);
      throw new Error("Expected assertion to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(AuthorizationError);
      expect((error as AuthorizationError).statusCode).toBe(403);
    }
  });
});

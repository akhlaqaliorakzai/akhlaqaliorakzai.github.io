import { simulateLatency } from "./async";

export interface ProjectApplicationPayload {
  projectSlug: string;
  name: string;
  email: string;
  profileUrl: string;
  pitch: string;
}

export interface ApplicationResult {
  success: true;
  referenceId: string;
}

export const applicationsService = {
  async submit(payload: ProjectApplicationPayload): Promise<ApplicationResult> {
    await simulateLatency(700);
    return {
      success: true,
      referenceId: `APP-${payload.projectSlug.slice(0, 4).toUpperCase()}-${Math.floor(
        Math.random() * 9000 + 1000,
      )}`,
    };
  },
};

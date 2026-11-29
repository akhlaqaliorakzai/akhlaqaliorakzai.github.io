import { PROJECTS, getFeaturedProjects, getProjectBySlug, getRelatedProjects } from "@/data/projects";
import type { Project } from "@/types";
import { simulateLatency } from "./async";

export interface ProjectQuery {
  search?: string;
  category?: string;
  platform?: string;
  status?: string;
}

/**
 * Mock implementation of the projects repository. Replace the body of each
 * function with a real HTTP call when a backend is available — the
 * signatures are designed to stay stable across that swap.
 */
export const projectsService = {
  async list(query: ProjectQuery = {}): Promise<Project[]> {
    await simulateLatency();

    return PROJECTS.filter((project) => {
      if (query.category && query.category !== "All" && project.category !== query.category) {
        return false;
      }
      if (query.platform && query.platform !== "All" && !project.platforms.includes(query.platform as Project["platforms"][number])) {
        return false;
      }
      if (query.status && query.status !== "All" && project.status !== query.status) {
        return false;
      }
      if (query.search) {
        const q = query.search.toLowerCase();
        const haystack = `${project.name} ${project.tagline} ${project.tags.join(" ")}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  },

  async getFeatured(): Promise<Project[]> {
    await simulateLatency(150);
    return getFeaturedProjects();
  },

  async getBySlug(slug: string): Promise<Project | undefined> {
    await simulateLatency(150);
    return getProjectBySlug(slug);
  },

  async getRelated(project: Project, limit = 3): Promise<Project[]> {
    await simulateLatency(150);
    return getRelatedProjects(project, limit);
  },
};

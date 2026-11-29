import { useEffect, useState } from "react";
import { projectsService, type ProjectQuery } from "@/services/projects.service";
import type { Project } from "@/types";

export function useProjects(query: ProjectQuery) {
  const [data, setData] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    projectsService.list(query).then((result) => {
      if (!active) return;
      setData(result);
      setLoading(false);
    });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.search, query.category, query.platform, query.status]);

  return { data, loading };
}

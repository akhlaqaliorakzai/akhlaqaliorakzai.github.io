import { useEffect, useState } from "react";
import { creatorsService, type CreatorQuery } from "@/services/creators.service";
import type { Creator } from "@/types";

export function useCreators(query: CreatorQuery) {
  const [data, setData] = useState<Creator[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    creatorsService.list(query).then((result) => {
      if (!active) return;
      setData(result);
      setLoading(false);
    });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.search, query.category, query.sort]);

  return { data, loading };
}

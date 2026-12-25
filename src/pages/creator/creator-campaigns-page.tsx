import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CreatorDiscoveryTab } from "@/features/campaign-management/components/creator/creator-discovery-tab";
import { CreatorApplicationsTab } from "@/features/campaign-management/components/creator/creator-applications-tab";
import { CreatorMyCampaignsTab } from "@/features/campaign-management/components/creator/creator-my-campaigns-tab";

const VALID_TABS = ["discover", "applications", "mine"] as const;
type CampaignsTab = (typeof VALID_TABS)[number];

function readTabParam(searchParams: URLSearchParams): CampaignsTab {
  const requested = searchParams.get("tab");
  return (VALID_TABS as readonly string[]).includes(requested ?? "") ? (requested as CampaignsTab) : "discover";
}

export default function CreatorCampaignsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = readTabParam(searchParams);

  function handleTabChange(tab: string) {
    setSearchParams(tab === "discover" ? {} : { tab }, { replace: true });
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Campaigns</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Discover open campaigns, track your applications, and manage campaigns you've joined.
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="discover">Discover</TabsTrigger>
          <TabsTrigger value="applications">My Applications</TabsTrigger>
          <TabsTrigger value="mine">My Campaigns</TabsTrigger>
        </TabsList>

        <TabsContent value="discover" className="mt-6">
          <CreatorDiscoveryTab />
        </TabsContent>
        <TabsContent value="applications" className="mt-6">
          <CreatorApplicationsTab />
        </TabsContent>
        <TabsContent value="mine" className="mt-6">
          <CreatorMyCampaignsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

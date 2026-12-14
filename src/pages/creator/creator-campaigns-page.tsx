import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CreatorDiscoveryTab } from "@/features/campaign-management/components/creator/creator-discovery-tab";
import { CreatorApplicationsTab } from "@/features/campaign-management/components/creator/creator-applications-tab";
import { CreatorMyCampaignsTab } from "@/features/campaign-management/components/creator/creator-my-campaigns-tab";

export default function CreatorCampaignsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Campaigns</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Discover open campaigns, track your applications, and manage campaigns you've joined.
        </p>
      </div>

      <Tabs defaultValue="discover">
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

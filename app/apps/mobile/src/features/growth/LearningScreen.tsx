import { useState } from "react";
import { useAuth } from "@/lib/auth/AuthContext";
import { Screen, Segmented } from "@/ui/kit";
import { CertsPanel, PathsPanel } from "./CertPathPanels";
import { CatalogPanel, MyLearningPanel } from "./LearningPanels";

type Tab = "mine" | "catalog" | "certs" | "paths";

export function LearningScreen() {
  const { me } = useAuth();
  const [tab, setTab] = useState<Tab>("mine");
  const [enrollmentId, setEnrollmentId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string | null>(null);

  return (
    <Screen title="Learning" back>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "mine", label: "My learning" },
          { value: "catalog", label: "Catalog" },
          { value: "certs", label: "Certs" },
          { value: "paths", label: "Paths" },
        ]}
      />
      {tab === "mine" && (
        <MyLearningPanel
          isManager={!!me?.capabilities.isManager}
          openId={enrollmentId}
          onOpen={setEnrollmentId}
          onOpenCourse={(id) => {
            setCourseId(id);
            setTab("catalog");
          }}
          onBrowse={() => setTab("catalog")}
        />
      )}
      {tab === "catalog" && (
        <CatalogPanel
          openId={courseId}
          onOpen={setCourseId}
          onOpenEnrollment={(id) => {
            setEnrollmentId(id);
            setTab("mine");
          }}
        />
      )}
      {tab === "certs" && <CertsPanel />}
      {tab === "paths" && <PathsPanel />}
    </Screen>
  );
}

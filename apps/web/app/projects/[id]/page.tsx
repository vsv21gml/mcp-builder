"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Anchor, Badge, Button, Card, Divider, Group, Modal, ScrollArea, Stack, Tabs, Text, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { ProjectCode } from "@mcp-builder/contracts";
import {
  createDeployment,
  createSnapshot,
  deleteDeployment,
  deleteSnapshot,
  getProject,
  listDeployments,
  listSnapshots,
  sampleGithubFiles
} from "../../lib/api";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false });

const formatDate = (value?: string) => (value ? new Date(value).toLocaleString() : "");

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id;
  const queryClient = useQueryClient();
  const [files, setFiles] = useState(sampleGithubFiles);
  const [activeDeploymentId, setActiveDeploymentId] = useState<string | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<string | null>("deployments");
  const [logModalOpen, setLogModalOpen] = useState(false);

  const projectQuery = useQuery({ queryKey: ["project", projectId], queryFn: () => getProject(projectId!), enabled: !!projectId });
  const snapshotsQuery = useQuery({
    queryKey: ["snapshots", projectId],
    queryFn: () => listSnapshots(projectId!),
    enabled: !!projectId
  });
  const deploymentsQuery = useQuery({
    queryKey: ["deployments", projectId],
    queryFn: () => listDeployments(projectId!),
    enabled: !!projectId,
    refetchInterval: 3000
  });

  const snapshotMutation = useMutation({
    mutationFn: async () => {
      if (!projectId) throw new Error("프로젝트를 찾을 수 없습니다");
      const payload: ProjectCode = { projectId, files, runtime: "node", entryPoint: "src/index.ts" } as ProjectCode;
      const snap = await createSnapshot(projectId, payload);
      notifications.show({ title: "코드 스냅샷", message: `snapshot ${snap.id}`, color: "teal" });
      queryClient.invalidateQueries({ queryKey: ["snapshots", projectId] });
      return snap;
    }
  });

  const deployMutation = useMutation({
    mutationFn: async () => {
      if (!projectId) throw new Error("프로젝트를 찾을 수 없습니다");
      const snap = await snapshotMutation.mutateAsync();
      const dep = await createDeployment(projectId, snap.id);
      notifications.show({ title: "배포 큐", message: dep.id, color: "violet" });
      queryClient.invalidateQueries({ queryKey: ["deployments", projectId] });
    }
  });

  const deleteDeploymentMutation = useMutation({
    mutationFn: (deploymentId: string) => deleteDeployment(projectId!, deploymentId),
    onSuccess: () => {
      notifications.show({ title: "배포 삭제", message: "배포가 삭제되었습니다", color: "red" });
      queryClient.invalidateQueries({ queryKey: ["deployments", projectId] });
      setLogModalOpen(false);
      setActiveDeploymentId(undefined);
    }
  });

  const deleteSnapshotMutation = useMutation({
    mutationFn: (snapshotId: string) => deleteSnapshot(projectId!, snapshotId),
    onSuccess: () => {
      notifications.show({ title: "스냅샷 삭제", message: "스냅샷이 삭제되었습니다", color: "red" });
      queryClient.invalidateQueries({ queryKey: ["snapshots", projectId] });
    }
  });

  const deployments = deploymentsQuery.data ?? [];
  const activeDeployment = deployments.find((d: any) => d.id === activeDeploymentId) || deployments[0];
  const snapshots = snapshotsQuery.data ?? [];

  const selectedFiles = useMemo(() => files, [files]);

  const handleFileChange = (index: number, next?: string) => {
    setFiles((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], content: next ?? "" };
      return updated;
    });
  };

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-start">
        <div>
          <Title order={2}>{projectQuery.data?.name || "프로젝트"}</Title>
          <Text c="dimmed" size="sm">
            {projectQuery.data?.description}
          </Text>
          <Group gap="xs" mt={6}>
            <Badge color="blue" variant="light">
              Snapshots {snapshots.length}
            </Badge>
            <Badge color="violet" variant="light">
              Deployments {deployments.length}
            </Badge>
          </Group>
        </div>
        <Group>
          <Button color="grape" variant="light" onClick={() => snapshotMutation.mutate()} loading={snapshotMutation.isPending}>
            코드 스냅샷
          </Button>
          <Button color="violet" onClick={() => deployMutation.mutate()} loading={deployMutation.isPending}>
            배포 트리거
          </Button>
        </Group>
      </Group>

      <Card withBorder radius="lg" p="md" shadow="sm">
        <Group justify="space-between" align="center" mb="sm">
          <Title order={5}>코드 편집</Title>
          <Button variant="light" onClick={() => setFiles(sampleGithubFiles)}>
            리셋
          </Button>
        </Group>
        <Stack gap="xs">
          {selectedFiles.map((file, idx) => (
            <Stack key={`${file.path}-${idx}`} gap={6}>
              <Group justify="space-between" align="center">
                <Text fw={600}>{file.path}</Text>
                <Badge variant="light" color="gray" size="xs">
                  GitHub MCP 샘플
                </Badge>
              </Group>
              <Card withBorder padding={0} radius="md" style={{ overflow: "hidden" }}>
                <MonacoEditor
                  height="240px"
                  language={file.path.endsWith(".ts") ? "typescript" : "json"}
                  theme="vs"
                  value={file.content}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    lineNumbers: "on",
                    wordWrap: "on",
                    scrollBeyondLastLine: false
                  }}
                  onChange={(val) => handleFileChange(idx, val || "")}
                />
              </Card>
            </Stack>
          ))}
          <Text size="xs" c="dimmed">
            런타임: node · 엔트리: src/index.ts (고정)
          </Text>
        </Stack>
      </Card>

      <Card withBorder radius="lg" p="md" shadow="sm">
        <Tabs value={activeTab} onChange={setActiveTab} keepMounted={false} variant="pills">
          <Tabs.List>
            <Tabs.Tab value="deployments">배포</Tabs.Tab>
            <Tabs.Tab value="snapshots">스냅샷</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="deployments" mt="md">
            <Group justify="space-between" mb="sm">
              <Title order={5}>배포</Title>
              <Badge color="green" variant="light">
                실험용 워커
              </Badge>
            </Group>
            <Divider my="sm" />
            <ScrollArea h="52vh" type="hover">
              <Stack gap="xs">
                {deployments.map((dep: any) => (
                  <Card
                    key={dep.id}
                    withBorder
                    padding="sm"
                    radius="md"
                    style={{ borderColor: activeDeployment?.id === dep.id ? "#5c7cfa" : undefined, cursor: "pointer" }}
                    onClick={() => {
                      setActiveDeploymentId(dep.id);
                      setLogModalOpen(true);
                    }}
                  >
                    <Group justify="space-between" align="flex-start">
                      <div>
                        <Group gap="xs" align="center">
                          <Badge color="violet" variant="light">
                            v{dep.version ?? 1}
                          </Badge>
                          <Text size="xs" c="dimmed">
                            {formatDate(dep.createdAt)}
                          </Text>
                        </Group>
                        <Text size="sm" fw={600} mt={4}>
                          {dep.status}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {dep.id}
                        </Text>
                        {dep.endpointUrl && (
                          <Anchor href={dep.endpointUrl} target="_blank" size="xs" c="blue.3">
                            {dep.endpointUrl}
                          </Anchor>
                        )}
                      </div>
                      <Badge size="sm" variant="light" color={dep.status === "active" ? "green" : "gray"}>
                        {dep.status}
                      </Badge>
                    </Group>
                    {dep.buildLogs && (
                      <Text size="xs" c="dimmed" mt={4} lineClamp={2} style={{ whiteSpace: "pre-wrap" }}>
                        {dep.buildLogs}
                      </Text>
                    )}
                  </Card>
                ))}
                {!deployments.length && <Text size="sm" c="dimmed">아직 배포가 없습니다.</Text>}
              </Stack>
            </ScrollArea>
          </Tabs.Panel>

          <Tabs.Panel value="snapshots" mt="md">
            <Group justify="space-between" mb="sm">
              <Title order={5}>스냅샷</Title>
              <Badge color="blue" variant="light">
                {snapshots.length}개
              </Badge>
            </Group>
            <Divider my="sm" />
            <ScrollArea h="52vh" type="hover">
              <Stack gap="xs">
                {snapshots.map((snap: any) => (
                  <Card key={snap.id} withBorder padding="sm" radius="md">
                    <Group justify="space-between" align="flex-start">
                      <div>
                        <Group gap="xs" align="center">
                          <Badge color="indigo" variant="light">
                            v{snap.version ?? 1}
                          </Badge>
                          <Text size="xs" c="dimmed">
                            {snap.createdAt ? new Date(snap.createdAt).toLocaleString() : ""}
                          </Text>
                        </Group>
                        <Text size="sm" fw={600} mt={4}>
                          {snap.runtime} | {snap.entryPoint}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {snap.id}
                        </Text>
                      </div>
                      <Group gap="xs">
                        <Button
                          size="xs"
                          variant="light"
                          color="teal"
                          onClick={() => {
                            setFiles(snap.files as any);
                            notifications.show({ title: "스냅샷 로드", message: `v${snap.version ?? ""} (${snap.id})`, color: "teal" });
                          }}
                        >
                          불러오기
                        </Button>
                        <Button
                          size="xs"
                          variant="light"
                          color="red"
                          onClick={() => deleteSnapshotMutation.mutate(snap.id)}
                        >
                          삭제
                        </Button>
                      </Group>
                    </Group>
                  </Card>
                ))}
                {!snapshots.length && <Text size="sm" c="dimmed">아직 스냅샷이 없습니다.</Text>}
              </Stack>
            </ScrollArea>
          </Tabs.Panel>
        </Tabs>
      </Card>

      <Modal opened={logModalOpen} onClose={() => setLogModalOpen(false)} title="배포 로그" size="lg" centered>
        {activeDeployment ? (
          <Stack>
            <Group justify="space-between" align="flex-start">
              <div>
                <Group gap="xs" align="center">
                  <Badge color="violet" variant="light">
                    v{activeDeployment.version ?? 1}
                  </Badge>
                  <Text size="xs" c="dimmed">
                    {formatDate(activeDeployment.createdAt)}
                  </Text>
                </Group>
                <Text size="sm" fw={600}>
                  {activeDeployment.id}
                </Text>
                <Text size="sm" c="dimmed">
                  상태: {activeDeployment.status}
                </Text>
                {activeDeployment.endpointUrl && (
                  <Anchor href={activeDeployment.endpointUrl} target="_blank" size="sm" c="blue.4">
                    {activeDeployment.endpointUrl}
                  </Anchor>
                )}
              </div>
              <Button size="xs" color="red" variant="light" onClick={() => deleteDeploymentMutation.mutate(activeDeployment.id)}>
                배포 삭제
              </Button>
            </Group>
            <Card withBorder padding="sm" radius="md">
              <Text size="xs" c="dimmed" style={{ whiteSpace: "pre-wrap" }}>
                {activeDeployment.buildLogs || "로그 없음"}
              </Text>
            </Card>
          </Stack>
        ) : (
          <Text size="sm">선택된 배포가 없습니다.</Text>
        )}
      </Modal>
    </Stack>
  );
}


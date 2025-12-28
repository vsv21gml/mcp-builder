"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Anchor, Badge, Button, Card, Divider, Grid, Group, Modal, ScrollArea, Stack, Tabs, Text, Title } from "@mantine/core";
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
  const [selectedFilePath, setSelectedFilePath] = useState(sampleGithubFiles[0]?.path ?? "");
  const [activeDeploymentId, setActiveDeploymentId] = useState<string | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<string | null>("deployments");
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | undefined>(undefined);
  const [initialFilesLoaded, setInitialFilesLoaded] = useState(false);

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
      notifications.show({ title: "스냅샷", message: `snapshot ${snap.id}`, color: "teal" });
      queryClient.invalidateQueries({ queryKey: ["snapshots", projectId] });
      return snap;
    }
  });

  const deployMutation = useMutation({
    mutationFn: async () => {
      if (!projectId) throw new Error("프로젝트를 찾을 수 없습니다");
      const snap = await snapshotMutation.mutateAsync();
      const dep = await createDeployment(projectId, snap.id);
      notifications.show({ title: "배포", message: dep.id, color: "violet" });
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
  const selectedSnapshot = snapshots.find((snap: any) => snap.id === selectedSnapshotId);
  const latestSnapshot = useMemo(() => {
    if (!snapshots.length) return undefined;
    const ordered = [...snapshots].sort((a: any, b: any) => {
      const aTime = new Date(a?.createdAt ?? 0).getTime();
      const bTime = new Date(b?.createdAt ?? 0).getTime();
      return bTime - aTime;
    });
    return ordered[0];
  }, [snapshots]);

  const normalizeFiles = (incoming: any): { path: string; content: string }[] => {
    if (Array.isArray(incoming)) return incoming as any;
    return Object.entries(incoming || {}).map(([path, content]) => ({ path, content: String(content) }));
  };

  const setFilesAndSelect = (incoming: any) => {
    const normalized = normalizeFiles(incoming);
    setFiles(normalized);
    setSelectedFilePath(normalized[0]?.path ?? "");
  };

  useEffect(() => {
    if (initialFilesLoaded) return;
    if (!snapshotsQuery.isFetched) return;

    if (latestSnapshot?.files) {
      setFilesAndSelect(latestSnapshot.files as any);
    } else {
      setFilesAndSelect(sampleGithubFiles);
    }
    setInitialFilesLoaded(true);
  }, [initialFilesLoaded, snapshotsQuery.isFetched, latestSnapshot]);

  useEffect(() => {
    if (!snapshots.length) {
      setSelectedSnapshotId(undefined);
      return;
    }
    if (!selectedSnapshotId || !snapshots.some((s: any) => s.id === selectedSnapshotId)) {
      setSelectedSnapshotId(snapshots[0].id);
    }
  }, [snapshots, selectedSnapshotId]);

  useEffect(() => {
    if (!selectedFilePath || !files.some((f) => f.path === selectedFilePath)) {
      setSelectedFilePath(files[0]?.path ?? "");
    }
  }, [files, selectedFilePath]);

  const handleFileChange = (path: string, next?: string) => {
    setFiles((prev) => prev.map((file) => (file.path === path ? { ...file, content: next ?? "" } : file)));
  };

  const handleLoadSnapshot = () => {
    if (!selectedSnapshot) return;
    setFilesAndSelect(selectedSnapshot.files as any);
    notifications.show({ title: "스냅샷 로드", message: `v${selectedSnapshot.version ?? ""} (${selectedSnapshot.id})`, color: "teal" });
  };

  const handleDeleteSnapshot = () => {
    if (!selectedSnapshot) return;
    deleteSnapshotMutation.mutate(selectedSnapshot.id);
  };

  const handleDeleteDeployment = () => {
    if (!activeDeployment) return;
    deleteDeploymentMutation.mutate(activeDeployment.id);
  };

  const selectedFile = useMemo(() => files.find((f) => f.path === selectedFilePath), [files, selectedFilePath]);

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
      </Group>

      <Grid columns={10} gutter="md">
        <Grid.Col span={{ base: 10, lg: 8 }}>
          <Card withBorder radius="lg" p="md" shadow="sm" flex="column">
            <Group justify="space-between" align="center" mb="sm">
              <Title order={5}>코드 편집</Title>
              <Group gap="xs">
                <Button variant="light" onClick={() => setFilesAndSelect(sampleGithubFiles)}>
                  리셋
                </Button>
                <Button color="grape" variant="light" onClick={() => snapshotMutation.mutate()} loading={snapshotMutation.isPending}>
                  스냅샷
                </Button>
                <Button color="violet" onClick={() => deployMutation.mutate()} loading={deployMutation.isPending}>
                  배포
                </Button>
              </Group>
            </Group>
            <Group align="flex-start" gap="md">
                  <Card withBorder radius="md" p="xs" w={220}>
                    <Stack gap="xs">
                      {files.map((file) => (
                        <Button
                          key={file.path}
                          size="xs"
                          variant={selectedFilePath === file.path ? "light" : "subtle"}
                          fullWidth
                          justify="flex-start"
                          onClick={() => setSelectedFilePath(file.path)}
                        >
                          {file.path}
                        </Button>
                      ))}
                    </Stack>
                  </Card>
                  {selectedFile ? (
                    <Card withBorder padding={0} radius="md" style={{ overflowY: "auto" }}>
                      <MonacoEditor
                        width='60vw'
                        height="80vh"
                        language={selectedFile.path.endsWith(".ts") ? "typescript" : "json"}
                        theme="vs"
                        value={selectedFile.content}
                        options={{
                          minimap: { enabled: false },
                          fontSize: 13,
                          lineNumbers: "on",
                          wordWrap: "on",
                          scrollBeyondLastLine: false
                        }}
                        onChange={(val) => handleFileChange(selectedFile.path, val || "")}
                      />
                    </Card>
                  ) : (
                    <Card withBorder radius="md" p="md">
                      <Text size="sm" c="dimmed">
                        파일이 없습니다.
                      </Text>
                    </Card>
                  )}
                  <Text size="xs" c="dimmed">
                    런타임: node · 엔트리: src/index.ts (고정)
                  </Text>
            </Group>
          </Card>
        </Grid.Col>

        <Grid.Col span={{ base: 10, lg: 2 }}>
          <Card withBorder radius="lg" p="md" shadow="sm">
            <Tabs value={activeTab} onChange={setActiveTab} keepMounted={false} variant="pills">
              <Tabs.List>
                <Tabs.Tab value="deployments">배포</Tabs.Tab>
                <Tabs.Tab value="snapshots">스냅샷</Tabs.Tab>
              </Tabs.List>

              <Tabs.Panel value="deployments" mt="md">
                <Group justify="space-between" mb="sm" align="center">
                  <Group gap="xs" align="center">
                    <Title order={5}>배포</Title>
                    <Badge color="green" variant="light">
                      {deployments.length}개
                    </Badge>
                  </Group>
                  <Button
                    size="xs"
                    color="red"
                    variant="light"
                    onClick={handleDeleteDeployment}
                    disabled={!activeDeployment}
                    loading={deleteDeploymentMutation.isPending}
                  >
                    삭제
                  </Button>
                </Group>
                <Divider my="sm" />
                <ScrollArea h="calc(80vh - 28px)" type="hover">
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
                        <Group justify="space-between" align="center">
                          <Group gap="xs" align="center">
                            <Badge color="violet" variant="light">
                              v{dep.version ?? 1}
                            </Badge>
                            <Text size="xs" c="dimmed">
                              {formatDate(dep.createdAt)}
                            </Text>
                          </Group>
                          <Badge size="sm" variant="light" color={dep.status === "active" ? "green" : "gray"}>
                            {dep.status}
                          </Badge>
                        </Group>
                      </Card>
                    ))}
                    {!deployments.length && <Text size="sm" c="dimmed">아직 배포가 없습니다.</Text>}
                  </Stack>
                </ScrollArea>
              </Tabs.Panel>

              <Tabs.Panel value="snapshots" mt="md">
                <Group justify="space-between" mb="sm" align="center">
                  <Group gap="xs" align="center">
                    <Title order={5}>스냅샷</Title>
                    <Badge color="blue" variant="light">
                      {snapshots.length}개
                    </Badge>
                  </Group>
                  <Group gap="xs">
                    <Button size="xs" variant="light" color="teal" onClick={handleLoadSnapshot} disabled={!selectedSnapshot}>
                      불러오기
                    </Button>
                    <Button
                      size="xs"
                      variant="light"
                      color="red"
                      onClick={handleDeleteSnapshot}
                      disabled={!selectedSnapshot}
                      loading={deleteSnapshotMutation.isPending}
                    >
                      삭제
                    </Button>
                  </Group>
                </Group>
                <Divider my="sm" />
                <ScrollArea h="52vh" type="hover">
                  <Stack gap="xs">
                    {snapshots.map((snap: any) => (
                      <Card
                        key={snap.id}
                        withBorder
                        padding="sm"
                        radius="md"
                        style={{ borderColor: selectedSnapshotId === snap.id ? "#5c7cfa" : undefined, cursor: "pointer" }}
                        onClick={() => setSelectedSnapshotId(snap.id)}
                      >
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
                          <Badge size="sm" variant="light" color={selectedSnapshotId === snap.id ? "violet" : "gray"}>
                            선택
                          </Badge>
                        </Group>
                      </Card>
                    ))}
                    {!snapshots.length && <Text size="sm" c="dimmed">아직 스냅샷이 없습니다.</Text>}
                  </Stack>
                </ScrollArea>
              </Tabs.Panel>
            </Tabs>
          </Card>
        </Grid.Col>
      </Grid>

      <Modal opened={logModalOpen} onClose={() => setLogModalOpen(false)} title="배포 로그" size="xl" centered>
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
            </Group>
            <Card withBorder padding="sm" radius="md" style={{ maxHeight: "70vh", minHeight: "320px", overflowY: "auto" }}>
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

"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  ScrollArea,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Title
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Project } from "@mcp-builder/contracts";
import { createProject, deleteProject, listProjects } from "../lib/api";

export default function ProjectsListPage() {
  const queryClient = useQueryClient();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newProject, setNewProject] = useState({ name: "", description: "" });

  const { data: projects } = useQuery<Project[]>({ queryKey: ["projects"], queryFn: listProjects });

  const createMutation = useMutation({
    mutationFn: () => createProject(newProject),
    onSuccess: (project) => {
      notifications.show({ title: "프로젝트 생성", message: project.name, color: "green" });
      setNewProject({ name: "", description: "" });
      setCreateModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteProject(id),
    onSuccess: () => {
      notifications.show({ title: "삭제 완료", message: "프로젝트가 삭제되었습니다", color: "red" });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    }
  });

  const projectRows = (projects ?? []).map((project) => (
    <Table.Tr key={project.id}>
      <Table.Td>
        <Button component={Link} href={`/projects/${project.id}`} variant="subtle" color="dark" size="sm">
          {project.name}
        </Button>
      </Table.Td>
      <Table.Td>{project.description || "-"}</Table.Td>
      <Table.Td>
        <Badge color={project.status === "active" ? "green" : "gray"} variant="light">
          {project.status}
        </Badge>
      </Table.Td>
      <Table.Td width={140}>
        <Group gap="xs">
          <Button size="xs" component={Link} href={`/projects/${project.id}`} variant="light" color="violet">
            상세
          </Button>
          <Button size="xs" color="red" variant="light" onClick={() => deleteMutation.mutate(project.id)}>
            삭제
          </Button>
        </Group>
      </Table.Td>
    </Table.Tr>
  ));

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <div>
          <Title order={2}>프로젝트 목록</Title>
          <Text c="dimmed" size="sm">
            테이블에서 프로젝트를 선택해 상세/배포를 확인하세요.
          </Text>
        </div>
        <Group gap="xs">
          <Button size="xs" variant="light" onClick={() => queryClient.invalidateQueries({ queryKey: ["projects"] })}>
            새로고침
          </Button>
          <Button size="xs" color="teal" onClick={() => setCreateModalOpen(true)}>
            프로젝트 생성
          </Button>
        </Group>
      </Group>

      <Paper withBorder radius="lg" p="md" shadow="sm" className="card-glow">
        <ScrollArea h={360} type="hover">
          <Table highlightOnHover withColumnBorders>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>이름</Table.Th>
                <Table.Th>설명</Table.Th>
                <Table.Th>상태</Table.Th>
                <Table.Th>액션</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>{projectRows}</Table.Tbody>
          </Table>
        </ScrollArea>
        {!projects?.length && <Text mt="sm" c="dimmed">아직 프로젝트가 없습니다.</Text>}
      </Paper>

      <Modal opened={createModalOpen} onClose={() => setCreateModalOpen(false)} title="프로젝트 생성" centered>
        <Stack>
          <TextInput
            label="이름"
            placeholder="My MCP"
            value={newProject.name}
            onChange={(e) => setNewProject({ ...newProject, name: e.currentTarget.value })}
          />
          <Textarea
            label="설명"
            placeholder="어떤 MCP 기능인지 설명"
            value={newProject.description}
            onChange={(e) => setNewProject({ ...newProject, description: e.currentTarget.value })}
          />
          <Button onClick={() => createMutation.mutate()} loading={createMutation.isPending}>
            생성하기
          </Button>
        </Stack>
      </Modal>
    </Stack>
  );
}


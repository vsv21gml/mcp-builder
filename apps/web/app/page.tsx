import Link from "next/link";
import { Badge, Button, Card, Container, Group, Stack, Text, Title } from "@mantine/core";

export default function HomePage() {
  return (
    <div className="app-shell">
      <div className="sidebar">
        <Stack gap="sm">
          <div>
            <Title order={4}>MCP Builder</Title>
          </div>
          <Stack gap="xs">
            <Button component={Link} href="/projects" variant="subtle" color="dark" fullWidth>
              프로젝트
            </Button>
          </Stack>
        </Stack>
      </div>
      <div className="main-area card-glow" style={{ margin: 16 }}>
        <Container size="lg" px={0}>
          <Stack gap="md">
            <div>
              <Badge size="lg" radius="sm" color="violet" variant="light">
                MCP Serverless Builder
              </Badge>
              <Title order={1} mt="sm">
                프로젝트별 MCP 서버를 빠르게 빌드·배포하세요
              </Title>
              <Text c="dimmed" mt="xs">
                사이드바에서 프로젝트를 선택해 관리하고 배포 흐름을 실행하세요.
              </Text>
              <Group mt="md">
                <Button component={Link} href="/projects" color="violet">
                  프로젝트로 이동
                </Button>
              </Group>
            </div>
            <Card withBorder radius="lg" padding="lg" shadow="sm" className="card-glow">
              <Title order={4}>바로 가기</Title>
              <Group mt="sm">
                <Button component={Link} href="/projects" variant="light" color="violet">
                  프로젝트 목록
                </Button>
              </Group>
            </Card>
          </Stack>
        </Container>
      </div>
    </div>
  );
}

import { Anchor, Badge, Button, Card, Group, Stack, Text, Title } from "@mantine/core";

export default function DeploymentsPage() {
  return (
    <Stack gap="md">
      <Group justify="space-between">
        <div>
          <Title order={2}>배포 프록시</Title>
          <Text c="dimmed" size="sm">
            활성 배포 엔드포인트를 확인하고, 런타임 프록시 경로(`/deployments/proxy/:projectId/*`)를 안내합니다.
          </Text>
        </div>
      </Group>

      <Card withBorder radius="lg" p="md" shadow="sm" className="card-glow">
        <Group justify="space-between" align="flex-start">
          <div>
            <Title order={4}>프록시 사용법</Title>
            <Text c="dimmed" size="sm" mt={4}>
              런타임 API가 활성 배포 엔드포인트를 찾아 프록시합니다. 프로젝트 ID를 지정해 호출하세요.
            </Text>
            <Stack gap={4} mt="sm">
              <Text size="sm">GET /deployments/proxy/&lt;projectId&gt;/</Text>
              <Text size="sm">예: http://localhost:4002/deployments/proxy/&lt;projectId&gt;/health</Text>
            </Stack>
          </div>
          <Badge color="blue" variant="light">
            Runtime API Stub
          </Badge>
        </Group>
        <Button mt="md" component={Anchor} href="/projects" variant="light" color="violet">
          프로젝트로 이동
        </Button>
      </Card>
    </Stack>
  );
}

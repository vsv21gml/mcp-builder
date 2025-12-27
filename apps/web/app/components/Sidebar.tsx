import Link from "next/link";
import { IconBrandStackshare, IconLayersLinked } from "@tabler/icons-react";
import { Button, Stack, Text, Title } from "@mantine/core";

const navItems = [
  { label: "프로젝트", href: "/projects", icon: IconLayersLinked },
  { label: "배포 프록시", href: "/deployments", icon: IconBrandStackshare }
];

export function Sidebar() {
  return (
    <div className="sidebar">
      <Stack gap="sm" align="stretch">
        <div>
          <Title order={4}>MCP Builder</Title>
        </div>
        <Stack gap="xs" align="stretch">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Button
                key={item.href}
                component={Link}
                href={item.href}
                variant="subtle"
                leftSection={<Icon size={16} />}
                fullWidth
                justify="flex-start"
              >
                {item.label}
              </Button>
            );
          })}
        </Stack>
      </Stack>
    </div>
  );
}

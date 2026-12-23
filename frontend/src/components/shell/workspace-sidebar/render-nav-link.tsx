"use client";

import type { RegisteredRouter } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import type { NavLinkProps } from "@/components/shell/workspace-sidebar/navigation";
import { buildNavLinkSearch } from "@/components/shell/workspace-sidebar/navigation";
import { buildCanonicalRolesSearch } from "@/lib/admin/navigation";
import type { InstanceLayoutSearch } from "@/lib/admin/search";
import { assertNever } from "@/lib/assert-never";
import { preloadRouteCode } from "@/lib/routes/code-preload";

export const renderNavLink = (link: NavLinkProps, router: RegisteredRouter) => {
  const routeId =
    link.to === "/instances/$instanceId" ||
    link.to === "/instances/$instanceId/roles" ||
    link.to === "/instances/$instanceId/databases/$databaseId"
      ? (`${link.to}/` as const)
      : link.to;

  const preloadCode = async () => {
    await preloadRouteCode(router, router.routesById[routeId]);
  };

  const updateSearch = (previous: InstanceLayoutSearch) =>
    buildNavLinkSearch(link, previous);

  const updateRoleSearch = (previous: InstanceLayoutSearch) =>
    buildCanonicalRolesSearch(previous, {
      currentPage: link.currentPage,
      targetPage: link.targetPage,
    });

  const intent = {
    onFocus: preloadCode,
    onMouseEnter: preloadCode,
    onTouchStart: preloadCode,
    preload: false,
  } as const;

  switch (link.to) {
    case "/instances/$instanceId": {
      return (
        <Link
          {...intent}
          params={link.params}
          search={updateSearch}
          to={link.to}
        />
      );
    }
    case "/instances/$instanceId/activity": {
      return (
        <Link
          {...intent}
          params={link.params}
          search={updateSearch}
          to={link.to}
        />
      );
    }
    case "/instances/$instanceId/configuration": {
      return (
        <Link
          {...intent}
          params={link.params}
          search={updateSearch}
          to={link.to}
        />
      );
    }
    case "/instances/$instanceId/roles": {
      return (
        <Link
          {...intent}
          params={link.params}
          search={updateRoleSearch}
          to={link.to}
        />
      );
    }
    case "/instances/$instanceId/databases/$databaseId": {
      return (
        <Link
          {...intent}
          params={link.params}
          search={updateSearch}
          to={link.to}
        />
      );
    }
    case "/instances/$instanceId/databases/$databaseId/extensions": {
      return (
        <Link
          {...intent}
          params={link.params}
          search={updateSearch}
          to={link.to}
        />
      );
    }
    case "/instances/$instanceId/databases/$databaseId/explorer": {
      return (
        <Link
          {...intent}
          params={link.params}
          search={updateSearch}
          to={link.to}
        />
      );
    }
    case "/instances/$instanceId/databases/$databaseId/sql": {
      return (
        <Link
          {...intent}
          params={link.params}
          search={updateSearch}
          to={link.to}
        />
      );
    }
    case "/instances/$instanceId/databases/$databaseId/workbench": {
      return (
        <Link
          {...intent}
          params={link.params}
          search={updateSearch}
          to={link.to}
        />
      );
    }
    default: {
      return assertNever(link);
    }
  }
};

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { OperationId } from '../api/generated/admin-roles';
import type { Principal } from '../api/principal';
import { createPermissions, type Permissions } from '../permissions';
import { routeHref, type Route } from '../router';

// The permissions of the API key for each component of the app. Use these components for
// each action: a link to a page, a button or a form. They show the action only if the role
// can do it. Thus the app shows no action that ends in a 403 response.

const PermissionsContext = createContext<Permissions | null>(null);

/**
 * Give the permissions of the principal to the components. Before the app knows the principal,
 * the provider gives no permissions, and the app shows no component that uses them. The provider
 * stays in the tree when the principal loads. Thus the layout keeps its elements and the focus.
 */
export function PermissionsProvider({ principal, children }: { principal: Principal | undefined; children: ReactNode }) {
  const permissions = useMemo(() => (principal ? createPermissions(principal) : null), [principal]);
  return <PermissionsContext.Provider value={permissions}>{children}</PermissionsContext.Provider>;
}

/** The permissions of the API key of the session. A component outside a PermissionsProvider gets an error. */
export function usePermissions(): Permissions {
  const permissions = useContext(PermissionsContext);
  if (!permissions) throw new Error('usePermissions needs a PermissionsProvider.');
  return permissions;
}

interface PermittedProps {
  /** The operation of the action, for example "unlockIdentity". */
  operation: OperationId;
  /** The tenant of the action, if the operation has a tenant. */
  tenantId?: string | null;
  /** The content if the role cannot use the operation, for example a read-only view. The default shows nothing. */
  fallback?: ReactNode;
  children: ReactNode;
}

/** Show the children only if the role can use the operation. Put each button or form of an action in it. */
export function Permitted({ operation, tenantId, fallback = null, children }: PermittedProps) {
  return <>{usePermissions().can(operation, tenantId) ? children : fallback}</>;
}

interface RouteLinkProps {
  to: Route;
  className?: string;
  translate?: 'no';
  /** The content without a link, if the role cannot open the page. The default shows nothing. */
  fallback?: ReactNode;
  children: ReactNode;
}

/** A link to a page of the app. If the role cannot open the page, show the fallback. */
export function RouteLink({ to, className, translate, fallback = null, children }: RouteLinkProps) {
  if (!usePermissions().canOpen(to)) return <>{fallback}</>;
  return (
    <a href={routeHref(to)} className={className} translate={translate}>
      {children}
    </a>
  );
}

import type { CurrencyCode } from '../utils/currency';

export type User = {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'superadmin';
  mustChangeCredentials: boolean;
};

export type NewUser = Pick<User, 'name' | 'email'> & { password: string };

export type InventoryStatus = 'in-stock' | 'low-stock' | 'out-of-stock';

export type LowStockItem = {
  id: string;
  name: string;
  quantity: number;
  minimumStock: number;
  unit: string;
};

export type InventoryItem = {
  id: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  minimumStock: number;
  unitCost: number;
  stockValue: number;
  status: InventoryStatus;
  updatedAt: string;
};

export type NewInventoryItem = Omit<
  InventoryItem,
  'id' | 'stockValue' | 'status' | 'updatedAt'
>;

export type InventoryOverview = {
  items: InventoryItem[];
  summary: {
    stockValue: number;
    lowStockItems: number;
    outOfStockItems: number;
    totalItems: number;
    movementsToday: number;
  };
};

export type DashboardActivity = {
  id: string;
  actorName: string;
  actorRole: User['role'];
  type: 'login' | 'user_created' | 'inventory_created' | 'inventory_updated' | 'stock_in' | 'stock_out';
  itemName: string | null;
  targetName: string | null;
  quantity: number | null;
  unit: string | null;
  createdAt: string;
};

export type ActivityPage = {
  activities: DashboardActivity[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type ActivityRetention = 'week' | 'month' | 'never';

export type DashboardOverview = {
  summary: {
    stockValue: number;
    totalItems: number;
    inStockItems: number;
    lowStockItems: number;
    outOfStockItems: number;
    activeUsers: number;
    movementsToday: number;
    stockInsToday: number;
    stockOutsToday: number;
    newItemsThisWeek: number;
  };
  activities: DashboardActivity[];
  activityTotal: number;
  lowStockItems?: LowStockItem[];
  dailyMovements: {
    date: string;
    label: string;
    incoming: number;
    outgoing: number;
  }[];
};

export type AuthSession = {
  accessToken: string;
  refreshToken: string;
  user: User;
};

export type AccountSettings = {
  currency: CurrencyCode;
  sessionDurationMinutes: number | null;
  activityRetention: ActivityRetention;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const API_URL = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!API_URL) {
    throw new Error('StockMate API URL is not configured for this app build.');
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
  } catch {
    throw new Error('Cannot reach StockMate. Check your connection and API URL.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof body === 'object' &&
      body !== null &&
      'message' in body &&
      typeof body.message === 'string'
        ? body.message
        : 'Something went wrong. Please try again.';
    throw new ApiError(message, response.status);
  }

  return body as T;
}

export const authApi = {
  register(name: string, email: string, password: string) {
    return request<AuthSession>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
  },

  login(email: string, password: string) {
    return request<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  requestPasswordReset(email: string) {
    return request<{ message: string }>('/auth/password-reset/request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  resetPassword(email: string, otp: string, password: string) {
    return request<{ message: string }>('/auth/password-reset', {
      method: 'POST',
      body: JSON.stringify({ email, otp, password }),
    });
  },

  refresh(refreshToken: string) {
    return request<AuthSession>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  },

  logout(refreshToken: string | null) {
    return request<void>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  },

  settings(accessToken: string) {
    return request<AccountSettings>('/settings', {
      headers: { Authorization: 'Bearer ' + accessToken },
    });
  },

  updateSettings(accessToken: string, settings: AccountSettings) {
    return request<AccountSettings>('/settings', {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + accessToken },
      body: JSON.stringify(settings),
    });
  },

  updateCredentials(
    accessToken: string,
    currentPassword: string,
    email: string,
    password: string,
  ) {
    return request<AuthSession>('/auth/credentials', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ currentPassword, email, password }),
    });
  },

  listUsers(accessToken: string) {
    return request<{ users: User[] }>('/users', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  createUser(accessToken: string, newUser: NewUser) {
    return request<{ user: User }>('/users', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(newUser),
    });
  },

  updateUser(accessToken: string, userId: string, updates: { email?: string; password?: string }) {
    return request<{ user: User }>(`/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(updates),
    });
  },

  deleteUser(accessToken: string, userId: string) {
    return request<void>(`/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  inventory(accessToken: string) {
    return request<InventoryOverview>('/inventory', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  dashboard(accessToken: string) {
    return request<DashboardOverview>('/dashboard', {
      headers: { Authorization: 'Bearer ' + accessToken },
    });
  },

  activities(accessToken: string, page: number) {
    return request<ActivityPage>(`/activities?page=${encodeURIComponent(String(page))}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  createInventoryItem(accessToken: string, item: NewInventoryItem) {
    return request<{ item: InventoryItem }>('/inventory', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(item),
    });
  },

  updateInventoryItem(
    accessToken: string,
    itemId: string,
    item: Partial<NewInventoryItem>,
  ) {
    return request<{ item: InventoryItem }>(`/inventory/${itemId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(item),
    });
  },

  moveInventory(
    accessToken: string,
    itemId: string,
    type: 'in' | 'out',
    quantity: number,
  ) {
    return request<{ item: InventoryItem }>(`/inventory/${itemId}/movements`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ type, quantity }),
    });
  },
};

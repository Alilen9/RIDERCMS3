import apiClient from '../client/apiClient';
import { Booth, DashboardSummary, UserRole } from '../types';

// Re-export so existing consumers of `adminService.DashboardSummary` keep working.
// The canonical definition now lives in `../types`.
export type { DashboardSummary } from '../types';

/**
 * =========================================================
 * USERS
 * =========================================================
 */

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  phoneNumber?: string;
  role: string;
  disabled: boolean;
  creationTime: string;
  lastSignInTime: string;
}

export interface ListUsersResponse {
  users: AdminUser[];
  nextPageToken?: string;
  total?: number;
}

export type UserAccountStatus = 'active' | 'disabled';

/**
 * =========================================================
 * BOOTH STATUS
 * =========================================================
 */

export interface AdminBoothStatus {
  boothUid: string;
  name: string;
  location: string;
  status: string;
  lastHeartbeatAt: string;

  slots: {
    slotIdentifier: string;

    status:
    | 'booting'
    | 'available'
    | 'occupied'
    | 'disabled'
    | 'error';

    doorStatus:
    | 'locked'
    | 'unlocked'
    | 'ajar'
    | 'unknown';

    userName: string | null;
    userPhone?: string | null;
    userEmail?: string | null;
    batteryOwner: string | null;
    pendingManualUnlock?: boolean;
    isRentalPool?: boolean;
    awaitingWithdrawal?: boolean;
    /** A rider has opened the door and has not locked it yet (there is no time limit). */
    depositInProgress?: { startedAt: string; userName: string | null } | null;

    battery: {
      isOccupied: boolean;
      chargeLevel: number;
      voltage?: number;
      temperature?: number;
    } | null;

    telemetry?: {
      batteryInserted: boolean;
      doorClosed: boolean;
      doorLocked: boolean;
      plugConnected: boolean;
      relayOn: boolean;
      soc: number;
      temperatureC: number;
      voltage: number;
      timestamp: number;
    };
  }[];
}

/**
 * =========================================================
 * TRANSACTIONS
 * =========================================================
 */

export interface AdminTransaction {
  txId: string;
  type: string;
  status: string;
  date: string;
  paymentId: string;
  userName: string;
  userEmail: string;
  boothUid: string | null;
  slotIdentifier: string | null;
  batteryUid: string | null;
}

export interface ListTransactionsResponse {
  transactions: AdminTransaction[];
  total: number;
}

/**
 * =========================================================
 * APPLICATION SETTINGS
 * =========================================================
 */

export interface AppSettings {
  /**
   * Standard charging / swap pricing.
   */
  pricing?: {
    cost_per_charge_percent: number;
    base_swap_fee: number;
    cost_per_kwh: number;
    overtime_penalty_per_min: number;
  };

  /**
   * =======================================================
   * RENTAL SETTINGS
   * =======================================================
   *
   * Controls rental battery allocation, pricing,
   * verification and rental behaviour.
   */
  rental?: {
    /**
     * Allocate the available rental battery
     * with the highest SOC first.
     *
     * Example:
     * R-1091 = 94%
     * R-1082 = 87%
     * R-1105 = 82%
     *
     * R-1091 will be selected first.
     */
    allocate_highest_soc_first: boolean;

    /**
     * Minimum SOC required before a battery
     * can be allocated for rental.
     *
     * Example:
     * 50 means batteries below 50% cannot
     * be assigned to a rider.
     */
    minimum_soc_percent: number;

    /**
     * Maximum number of rental batteries
     * one user can have at the same time.
     */
    max_rental_batteries_per_user: number;

    /**
     * Maximum/recommended rental duration
     * in minutes before overtime rules apply.
     */
    rental_time_limit_minutes: number;

    /**
     * Rental energy charge in KES per 1% of SOC consumed.
     */
    rental_energy_rate_per_percent: number;

    /**
     * Deprecated legacy key (KES per full battery). Used as a fallback
     * when rental_energy_rate_per_percent is not set.
     */
    rental_energy_rate_per_kwh?: number;

    /**
     * Rental time charge in KES per minute.
     */
    rental_time_rate_per_minute: number;

    /**
     * Require the rider to scan the assigned
     * rental battery before it can be issued.
     */
    require_rental_scan_before_issue: boolean;

    /**
     * Require the rider to scan the rental
     * battery when returning it.
     */
    require_return_scan: boolean;

    /**
     * Automatically put a returned rental
     * battery into charging status.
     */
    auto_charge_returned_battery: boolean;

    /**
     * Allow a rider to use a rental battery
     * while their own battery is charging.
     */
    allow_rental_while_own_battery_charging: boolean;

    /**
     * Master switch for the rental battery feature.
     * When false, rental UI is hidden from riders and
     * the user-facing rental endpoints reject requests.
     */
    enabled?: boolean;
  };

  /**
   * User access control.
   */
  access_control?: {
    allow_open_registration: boolean;
  };
}

/**
 * =========================================================
 * BOOTHS
 * =========================================================
 */

export interface CreateBoothData {
  name: string;
  locationAddress: string;
  latitude?: number;
  longitude?: number;
  initialSlots: number;
}

export interface UpdateBoothData {
  name?: string;
  locationAddress?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface CreateBoothResponse {
  message: string;
  boothUid: string;
}

/**
 * Creates a new booth.
 */
export const createBooth = async (
  boothData: CreateBoothData
): Promise<CreateBoothResponse> => {
  const response = await apiClient.post<CreateBoothResponse>(
    '/admin/booths',
    boothData
  );

  return response.data;
};

export interface ListBoothsResponse {
  booths: Booth[];
  total: number;
};

/**
 * Fetches all booths.
 */
export const getBooths = async (): Promise<ListBoothsResponse> => {
  const response = await apiClient.get<ListBoothsResponse>(
    '/admin/booths'
  );

  return response.data;
};

/**
 * Updates a booth.
 */
export const updateBooth = async (
  boothUid: string,
  boothData: UpdateBoothData
): Promise<Booth> => {
  const response = await apiClient.patch<{
    message: string;
    booth: Booth;
  }>(
    `/admin/booths/${boothUid}`,
    boothData
  );

  return response.data.booth;
};

/**
 * Deletes a booth.
 */
export const deleteBooth = async (
  boothUid: string
): Promise<void> => {
  await apiClient.delete(
    `/admin/booths/${boothUid}`
  );
};

/**
 * =========================================================
 * BOOTH SLOTS
 * =========================================================
 */

/**
 * Deletes a booth slot.
 */
export const deleteBoothSlot = async (
  boothUid: string,
  slotIdentifier: string
): Promise<void> => {
  try {
    await apiClient.delete(
      `/admin/booths/${boothUid}/slots/${slotIdentifier}`
    );
  } catch (error) {
    console.error(
      `Failed to delete slot ${slotIdentifier} from booth ${boothUid}:`,
      error
    );

    throw error;
  }
};

/**
 * Updates the status of a booth slot.
 */
export const updateSlotStatus = async (
  boothUid: string,
  slotIdentifier: string,
  status: 'available' | 'disabled'
): Promise<{
  message: string;
  slot: any;
}> => {
  const response = await apiClient.post(
    `/admin/booths/${boothUid}/slots/${slotIdentifier}/status`,
    {
      status,
    }
  );

  return response.data;
};

export interface SlotCommand {
  [key: string]: any;
}

/**
 * Sends a command to a booth slot.
 */
export const sendSlotCommand = async (
  boothUid: string,
  slotIdentifier: string,
  command: SlotCommand
): Promise<void> => {
  await apiClient.post(
    `/admin/booths/${boothUid}/slots/${slotIdentifier}/command`,
    command
  );
};

export interface ManualWithdrawResponse {
  sessionId: number;
  amount: number;
  userName: string;
  slotIdentifier: string;
}

/**
 * Triggers a manual withdrawal for a slot occupied by a user's battery.
 * @param boothUid The UID of the target booth.
 * @param slotIdentifier The identifier of the target slot.
 * @returns A promise that resolves with the created withdrawal session details.
 */
export const manualWithdrawSlot = async (
  boothUid: string,
  slotIdentifier: string
): Promise<ManualWithdrawResponse> => {
  const response = await apiClient.post<ManualWithdrawResponse>(
    `/admin/booths/${boothUid}/slots/${slotIdentifier}/manual-withdraw`
  );
  return response.data;
};

/**
 * =========================================================
 * USERS
 * =========================================================
 */

/**
 * Fetches paginated users.
 */
export const getUsers = async (
  pageToken?: string
): Promise<ListUsersResponse> => {
  try {
    const response =
      await apiClient.get<ListUsersResponse>(
        '/admin/users',
        {
          params: {
            pageToken,
            pageSize: 50,
          },
        }
      );

    return response.data;
  } catch (error) {
    console.error(
      'Failed to fetch users:',
      error
    );

    throw error;
  }
};

/**
 * Sets user role.
 */
export const setRole = async (
  userId: string,
  newRole: UserRole
): Promise<void> => {
  try {
    await apiClient.put(
      `/admin/users/${userId}/role`,
      {
        role: newRole,
      }
    );
  } catch (error) {
    console.error(
      `Failed to set role for user ${userId}:`,
      error
    );

    throw error;
  }
};

/**
 * Sets user account status.
 */
export const setUserStatus = async (
  payload: {
    uid: string;
    status: string;
  }
): Promise<void> => {
  try {
    await apiClient.post(
      '/admin/users/set-status',
      payload
    );
  } catch (error) {
    console.error(
      `Failed to set status for user ${payload.uid}:`,
      error
    );

    throw error;
  }
};

/**
 * Deletes a user.
 */
export const deleteUser = async (
  userId: string
): Promise<{ softDeleted?: boolean; message?: string }> => {
  try {
    const response = await apiClient.delete<{
      softDeleted?: boolean;
      message?: string;
    }>(`/admin/users/${userId}`);
    return response.data;
  } catch (error) {
    console.error(
      `Failed to delete user ${userId}:`,
      error
    );

    throw error;
  }
};

/**
 * Sends a password reset email to the specified user.
 * @param userId The UID of the user to reset the password for.
 */
export const resetUserPassword = async (
  userId: string
): Promise<void> => {
  try {
    await apiClient.post(
      `/admin/users/${userId}/reset-password`
    );
  } catch (error) {
    console.error(
      `Failed to reset password for user ${userId}:`,
      error
    );

    throw error;
  }
};

/**
 * =========================================================
 * BOOTH STATUS
 * =========================================================
 */

export const getBoothStatus =
  async (): Promise<AdminBoothStatus[]> => {
    try {
      const response =
        await apiClient.get<AdminBoothStatus[]>(
          '/admin/booths/status',
          {
            params: {
              _: new Date().getTime(),
            },
          }
        );

      return response.data;
    } catch (error) {
      console.error(
        'Failed to fetch booths status:',
        error
      );

      throw error;
    }
  };

/**
 * =========================================================
 * TRANSACTIONS
 * =========================================================
 */

export const getTransactions = async (
  limit: number,
  offset: number,
  filters?: {
    searchTerm?: string;
    status?: string;
  }
): Promise<ListTransactionsResponse> => {
  try {
    const response =
      await apiClient.get<ListTransactionsResponse>(
        '/admin/transactions',
        {
          params: {
            limit,
            offset,
            ...filters,
          },
        }
      );

    return response.data;
  } catch (error) {
    console.error(
      'Failed to fetch transactions:',
      error
    );

    throw error;
  }
};

/**
 * =========================================================
 * SETTINGS
 * =========================================================
 */

/**
 * Fetches application settings.
 */
export const getSettings =
  async (): Promise<AppSettings> => {
    try {
      const response =
        await apiClient.get<AppSettings>(
          '/admin/settings'
        );

      return response.data;
    } catch (error) {
      console.error(
        'Failed to fetch settings:',
        error
      );

      throw error;
    }
  };

/**
 * Updates application settings.
 */
export const updateSettings = async (
  settings: Partial<AppSettings>
): Promise<void> => {
  try {
    await apiClient.post(
      '/admin/settings',
      settings
    );
  } catch (error) {
    console.error(
      'Failed to update settings:',
      error
    );

    throw error;
  }
};

/**
 * =========================================================
 * SLOT DETAILS
 * =========================================================
 */

export interface SlotDetails {
  slotIdentifier: string;
  isCharging: boolean;
  chargeLevel: number;
  status: string;
  userName: string | null;
}

/**
 * Fetches detailed slot information.
 */
export const getSlotDetails = async (
  boothUid: string,
  slotIdentifier: string
): Promise<SlotDetails> => {
  try {
    const response =
      await apiClient.get<SlotDetails>(
        `/booths/${boothUid}/slots/${slotIdentifier}`
      );

    return response.data;
  } catch (error) {
    console.error(
      `Failed to fetch slot details for ${boothUid}/${slotIdentifier}:`,
      error
    );

    throw error;
  }
};

export interface SlotWithdrawalInfo {
  userId: string;
  userName: string;
  userPhone: string;
  calculatedAmount: number;
  socAtDeposit: number;
  socCurrent: number;
  chargeDurationMinutes: number;
}

/**
 * Fetches withdrawal information.
 */
export const getSlotWithdrawalInfo = async (
  boothUid: string,
  slotIdentifier: string
): Promise<SlotWithdrawalInfo> => {
  try {
    const response =
      await apiClient.get<SlotWithdrawalInfo>(
        `/admin/booths/${boothUid}/slots/${slotIdentifier}/withdrawal-info`
      );

    return response.data;
  } catch (error) {
    console.error(
      `Failed to fetch withdrawal info for ${boothUid}/${slotIdentifier}:`,
      error
    );

    throw error;
  }
};

export interface ReconcileDepositResponse {
  boothUid: string;
  slotIdentifier: string;
  reconciled: boolean;
  depositId: number | null;
  previousStatus: string | null;
  newStatus: string | null;
  reason: string;
}

/**
 * Re-syncs a slot's deposit status against the physically present battery.
 * If a deposit was wrongly marked 'failed' while its battery is still in the
 * slot, the backend restores it to 'completed' so the user's credit is recovered.
 * @param boothUid The UID of the target booth.
 * @param slotIdentifier The identifier of the target slot.
 * @returns A promise that resolves with the reconciliation outcome.
 */
export const reconcileSlotDeposit = async (
  boothUid: string,
  slotIdentifier: string
): Promise<ReconcileDepositResponse> => {
  const response = await apiClient.post<ReconcileDepositResponse>(
    `/admin/booths/${boothUid}/slots/${slotIdentifier}/reconcile-deposit`
  );
  return response.data;
};

/**
 * =========================================================
 * SIMULATION TOOLS
 * =========================================================
 */

/**
 * Simulates hardware confirmation of a battery deposit.
 */
export const simulateConfirmDeposit = async (
  data: {
    boothUid: string;
    slotIdentifier: string;
    chargeLevel: number;
  }
): Promise<void> => {
  await apiClient.post(
    '/admin/simulate/confirm-deposit',
    data
  );
};

/**
 * Simulates a successful M-Pesa payment.
 */
export const simulateConfirmPayment = async (
  data: {
    checkoutRequestId: string;
  }
): Promise<void> => {
  await apiClient.post(
    '/admin/simulate/confirm-payment',
    data
  );
};

/**
 * Resets booth slots.
 */
export const resetBoothSlots = async (
  boothUid: string,
  slotIdentifier?: string,
  force = false
): Promise<void> => {
  await apiClient.post(`/admin/booths/${boothUid}/reset-slots`, {
    ...(slotIdentifier ? { slotIdentifier } : {}),
    ...(force ? { force: true } : {}),
  });
};

export interface ResetBlocker {
  slotIdentifier: string;
  sessionId: number;
  reason: 'deposit_in_progress' | 'rider_battery_present';
  userName: string | null;
  since: string;
}

/**
 * Returns the blockers when the server refused a reset (HTTP 409 requiresForce),
 * or null for any other error.
 */
export const getResetBlockers = (error: unknown): ResetBlocker[] | null => {
  const response = (error as {
    response?: { status?: number; data?: { requiresForce?: boolean; blockers?: ResetBlocker[] } };
  })?.response;
  if (response?.status === 409 && response.data?.requiresForce) {
    return response.data.blockers ?? [];
  }
  return null;
};

/**
 * =========================================================
 * OPERATORS
 * =========================================================
 */

export interface InviteOperatorData {
  email: string;
  name: string;
}

/**
 * Invites an operator.
 */
export const inviteOperator = async (
  inviteData: InviteOperatorData
): Promise<AdminUser> => {
  try {
    const response =
      await apiClient.post<{
        user: AdminUser;
      }>(
        '/admin/invite-operator',
        inviteData
      );

    return response.data.user;
  } catch (error) {
    console.error(
      'Failed to invite operator:',
      error
    );

    throw error;
  }
};

/**
 * =========================================================
 * DASHBOARD
 * =========================================================
 */

/**
 * Fetches dashboard summary.
 * Date range is optional; omitted params preserve the previous no-arg behaviour.
 */
export const getDashboardSummary = async (
  params?: { startDate?: string; endDate?: string }
): Promise<DashboardSummary> => {
  try {
    const response =
      await apiClient.get<DashboardSummary>(
        '/admin/dashboard-summary',
        params ? { params } : undefined
      );

    return response.data;
  } catch (error) {
    console.error(
      'Failed to fetch dashboard summary:',
      error
    );

    throw error;
  }
};

/**
 * =========================================================
 * SESSIONS
 * =========================================================
 */

export interface AdminSession {
  id: number;

  sessionType:
  | 'deposit'
  | 'withdrawal';

  status:
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'cancelled';

  amount: number | null;

  createdAt: string;

  userEmail: string | null;

  userName?: string | null;

  userPhoneNumber: string | null;

  boothUid: string | null;

  slotIdentifier: string | null;

  batteryUid: string | null;

  /** True when an admin created this withdrawal via a manual-withdraw flow. */
  isManual?: boolean;

  /** Firebase UID of the admin who initiated it (null for legacy rows). */
  initiatedBy?: string | null;

  initiatedByName?: string | null;

  initiatedByEmail?: string | null;
}

export interface UpdateAdminSessionData {
  status: AdminSession['status'];
  amount: number | null;
  createdAt: string;
  userEmail: string | null;
  userPhoneNumber: string | null;
  boothUid: string | null;
  slotIdentifier: string | null;
  batteryUid: string | null;
  reason: string;
}

export interface ListSessionsResponse {
  sessions: AdminSession[];
  total: number;
}

export interface SessionFilters {
  searchTerm?: string;
  status?: string;
  sessionType?: string;
  boothUid?: string;
  slotIdentifier?: string;
  dateFrom?: string;
  dateTo?: string;
  userId?: string;
  /** '' = all sessions, 'manual' = all manual withdrawals, 'mine' = manual withdrawals I initiated. */
  manualFilter?: '' | 'manual' | 'mine';
}

/**
 * Fetches sessions.
 */
export const getSessions = async (
  limit: number,
  offset: number,
  filters?: SessionFilters
): Promise<ListSessionsResponse> => {
  try {
    const { manualFilter, ...restFilters } = filters ?? {};
    const response =
      await apiClient.get<ListSessionsResponse>(
        '/admin/sessions',
        {
          params: {
            limit,
            offset,
            ...restFilters,
            ...(manualFilter === 'manual' ? { manual: 'true' } : {}),
            ...(manualFilter === 'mine' ? { mine: 'true' } : {}),
          },
        }
      );

    return response.data;
  } catch (error) {
    console.error(
      'Failed to fetch sessions:',
      error
    );

    throw error;
  }
};

/**
 * Deletes a session.
 */
export const deleteSession = async (
  sessionId: number
): Promise<void> => {
  try {
    await apiClient.delete(
      `/admin/sessions/${sessionId}`
    );
  } catch (error) {
    console.error(
      `Failed to delete session ${sessionId}:`,
      error
    );

    throw error;
  }
};

/**
 * Updates an admin session and records the required reason for the change.
 */
export const updateAdminSession = async (
  sessionId: number,
  data: UpdateAdminSessionData
): Promise<void> => {
  try {
    await apiClient.patch(
      `/admin/sessions/${sessionId}`,
      data
    );
  } catch (error) {
    console.error(
      `Failed to update session ${sessionId}:`,
      error
    );

    throw error;
  }
};

/**
 * =========================================================
 * PAYMENTS
 * =========================================================
 */

export interface AdminPayment {
  id: number;
  callbackType: string;
  payload: any;
  notes: string;
  createdAt: string;
  amount: number | null;
  userName: string | null;
  userEmail: string | null;
}

export interface ListPaymentsResponse {
  payments: AdminPayment[];
  total: number;
  totalSuccessfulAmount: number;
  todaySuccessfulAmount: number;
  monthSuccessfulAmount: number;
}

export interface PaymentFilters {
  searchTerm?: string;
  startDate?: string;
  endDate?: string;
  status?: 'success' | 'failure' | '';
  boothUid?: string;
  sortBy?: 'amount' | 'date';
  sortOrder?: 'ASC' | 'DESC';
}

/**
 * Fetches payments.
 */
export const getPayments = async (
  limit: number,
  offset: number,
  filters?: PaymentFilters
): Promise<ListPaymentsResponse> => {
  try {
    const response =
      await apiClient.get<ListPaymentsResponse>(
        '/admin/payments',
        {
          params: {
            limit,
            offset,
            ...filters,
          },
        }
      );

    return response.data;
  } catch (error) {
    console.error(
      'Failed to fetch payments:',
      error
    );

    throw error;
  }
};

/**
 * =========================================================
 * RENTAL FLEET
 * =========================================================
 */

export interface RentalFleetIssued {
  batteryUid: string;

  state:
  | 'ISSUED'
  | 'RETURNED';

  sessionId: number;

  rentedAt: string;

  sourceBoothUid: string;

  sourceBoothName: string | null;

  sourceSlotIdentifier: string;

  user: {
    name: string;
    phone: string;
    email: string;
  };
}

export interface RentalFleetInSlot {
  batteryUid: string;

  state: 'IN_SLOT';

  boothUid: string;

  boothName: string | null;

  slotIdentifier: string;

  chargeLevel: number | null;

  slotStatus: string;
}

export interface RentalFleetResponse {
  total: number;

  issued: RentalFleetIssued[];

  inSlots: RentalFleetInSlot[];
}

/**
 * Fetches rental fleet.
 */
export const getRentalFleet =
  async (): Promise<RentalFleetResponse> => {
    try {
      const response =
        await apiClient.get<RentalFleetResponse>(
          '/admin/rentals/fleet'
        );

      return response.data;
    } catch (error) {
      console.error(
        'Failed to fetch rental fleet:',
        error
      );

      throw error;
    }
  };

/**
 * =========================================================
 * RENTAL BATTERY SORTING
 * =========================================================
 */

/**
 * Sort rental batteries by SOC.
 *
 * Highest SOC comes first.
 *
 * Example:
 *
 * R-1091 -> 94%
 * R-1082 -> 87%
 * R-1105 -> 82%
 */
export const sortRentalBatteriesBySoc = (
  batteries: RentalFleetInSlot[]
): RentalFleetInSlot[] => {
  return [...batteries].sort(
    (a, b) =>
      (b.chargeLevel ?? 0) -
      (a.chargeLevel ?? 0)
  );
};

/**
 * =========================================================
 * RENTAL SESSIONS
 * =========================================================
 */

export interface RentalSession {
  id: string;
  riderName: string;
  phone?: string;
  rentalBatteryId: string;
  ownBatteryId?: string;
  durationMinutes?: number;
  amount?: number;
  totalAmount?: number;
  status?: string;
  startTime?: string;
}

export interface RentalSessionsResponse {
  sessions: RentalSession[];
  total: number;
}

/**
 * Fetches rental battery sessions.
 */
export const getRentalSessions =
  async (): Promise<RentalSessionsResponse> => {
    try {
      const response =
        await apiClient.get<RentalSessionsResponse>(
          '/admin/rentals/sessions'
        );

      return response.data;
    } catch (error) {
      console.error(
        'Failed to fetch rental sessions:',
        error
      );

      throw error;
    }
  };

/**
 * =========================================================
 * RENTAL BATTERY ADMIN ACTIONS
 * =========================================================
 */

export interface CreateRentalBatteryData {
  batteryUid: string;
  /**
   * Optional override. When omitted, the backend reads the
   * battery's live SOC from the slot it is placed into.
   */
  chargeLevel?: number;
  boothUid: string;
  slotIdentifier: string;
  notes?: string;
}

export interface CreateRentalBatteryResponse {
  batteryUid: string;
  chargeLevel: number;
  boothUid: string;
  slotIdentifier: string;
  notes?: string | null;
  /**
   * Present when the backend reserved the slot and is waiting for the battery to
   * be physically inserted. Status is 'opening' until hardware confirms it, at
   * which point the placement completes and it becomes 'placed'. Dev booths
   * return 'placed' immediately.
   */
  placement?: {
    placementId: string;
    status: 'opening' | 'placed' | 'reverted' | 'timeout' | 'cancelled';
    boothUid: string;
    slotIdentifier: string;
  };
}

export type RentalPlacementStatus = 'opening' | 'waiting' | 'placed' | 'reverted' | 'timeout' | 'cancelled';

export interface RentalPlacementResponse {
  placementId: string;
  status: RentalPlacementStatus;
}

/**
 * Adds a battery to the rental pool.
 */
export const createRentalBattery =
  async (
    data: CreateRentalBatteryData
  ): Promise<CreateRentalBatteryResponse> => {
    try {
      const response =
        await apiClient.post<CreateRentalBatteryResponse>(
          '/admin/rentals',
          data
        );

      return response.data;
    } catch (error) {
      console.error(
        'Failed to create rental battery:',
        error
      );

      throw error;
    }
  };

export interface ConvertExistingBatteryData {
  batteryUid: string;
  boothUid: string;
  slotIdentifier: string;
  notes?: string;
}

export interface ConvertExistingBatteryResponse {
  batteryUid: string;
  boothUid: string;
  slotIdentifier: string;
  converted: boolean;
  notes?: string | null;
}

/**
 * Designates a battery that is already physically inside a booth slot as
 * rental-pool stock. Unlike `createRentalBattery`, this does not open the slot
 * or run the placement flow — it only registers the battery identity and pairs
 * it to the slot it already occupies.
 */
export const convertExistingBatteryToRental =
  async (
    data: ConvertExistingBatteryData
  ): Promise<ConvertExistingBatteryResponse> => {
    try {
      const response =
        await apiClient.post<ConvertExistingBatteryResponse>(
          '/admin/rentals/convert',
          data
        );

      return response.data;
    } catch (error) {
      console.error(
        'Failed to convert existing battery to rental:',
        error
      );

      throw error;
    }
  };

/**
 * Polls an admin rental-stock placement until the battery is confirmed inserted
 * ('placed'), still pending ('waiting'), or timed out / reverted.
 */
export const getRentalPlacementStatus =
  async (
    placementId: string
  ): Promise<RentalPlacementResponse> => {
    try {
      const response =
        await apiClient.get<RentalPlacementResponse>(
          `/admin/rentals/placement/${encodeURIComponent(
            placementId
          )}/status`
        );

      return response.data;
    } catch (error) {
      console.error(
        'Failed to get rental placement status:',
        error
      );

      throw error;
    }
  };

/**
 * Cancels an admin rental-stock placement that is still waiting for its battery.
 */
export const cancelRentalPlacement =
  async (
    placementId: string
  ): Promise<RentalPlacementResponse> => {
    try {
      const response =
        await apiClient.post<RentalPlacementResponse>(
          `/admin/rentals/placement/${encodeURIComponent(
            placementId
          )}/cancel`
        );

      return response.data;
    } catch (error) {
      console.error(
        'Failed to cancel rental placement:',
        error
      );

      throw error;
    }
  };

export interface WithdrawRentalBatteryData {
  reason: string;
  notes?: string;
}

export interface WithdrawRentalBatteryResponse {
  batteryUid: string;
  withdrawn: boolean;
  reason: string;
  notes?: string | null;
}

/**
 * Withdraws a battery from the rental pool.
 */
export const withdrawRentalBattery =
  async (
    batteryUid: string,
    data: WithdrawRentalBatteryData
  ): Promise<WithdrawRentalBatteryResponse> => {
    try {
      const response =
        await apiClient.post<WithdrawRentalBatteryResponse>(
          `/admin/rentals/${encodeURIComponent(
            batteryUid
          )}/withdraw`,
          data
        );

      return response.data;
    } catch (error) {
      console.error(
        'Failed to withdraw rental battery:',
        error
      );

      throw error;
    }
  };
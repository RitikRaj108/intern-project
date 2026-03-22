'use client';

import { api } from './api';
import { HelpdeskTicket } from '@/types';

export interface HelpdeskResponse {
  data: HelpdeskTicket[];
  total: number;
  hasMore: boolean;
}

export interface CursorHelpdeskResponse {
  data: HelpdeskTicket[];
  total: number;
  nextCursor: string | null;
  hasMore: boolean;
}

// ============================
// HELPDESK API
// ============================
/**
 * Helpdesk API
 * @see Backend Controller: backend/src/helpdesk/helpdesk.controller.ts
 * @see Backend Service:    backend/src/helpdesk/helpdesk.service.ts
 */
export const helpdeskApi = {
  /**
   * Get helpdesk tickets with offset-based pagination (Admin only)
   */
  getAll: async (limit = 20, offset = 0, status?: string, search?: string): Promise<HelpdeskResponse> => {
    const params = new URLSearchParams();
    params.append('limit', limit.toString());
    params.append('offset', offset.toString());
    if (status) params.append('status', status);
    if (search) params.append('search', search);

    const response = await api.get<HelpdeskResponse>(`/helpdesk?${params}`);
    return response.data;
  },

  /**
   * Get helpdesk tickets with cursor-based pagination (Admin only)
   */
  getAllCursor: async (limit = 20, cursor?: string, status?: string, search?: string): Promise<CursorHelpdeskResponse> => {
    const params: Record<string, string | number> = { limit };
    if (cursor) params.cursor = cursor;
    if (status) params.status = status;
    if (search) params.search = search;

    const response = await api.get<CursorHelpdeskResponse>('/helpdesk/cursor', { params });
    return response.data;
  },

  /**
   * Delete a helpdesk ticket
   */
  delete: async (ticketId: string): Promise<{ message: string }> => {
    const response = await api.delete<{ message: string }>(`/helpdesk/${ticketId}`);
    return response.data;
  },

  /**
   * Mark a ticket as resolved
   */
  resolve: async (ticketId: string): Promise<HelpdeskTicket> => {
    const response = await api.patch<HelpdeskTicket>(`/helpdesk/${ticketId}/resolve`);
    return response.data;
  },

  /**
   * Toggle ticket status between resolved and pending
   */
  toggleStatus: async (ticketId: string): Promise<HelpdeskTicket> => {
    const response = await api.patch<HelpdeskTicket>(`/helpdesk/${ticketId}/toggle-status`);
    return response.data;
  },
};

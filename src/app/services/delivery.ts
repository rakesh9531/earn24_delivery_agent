import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class DeliveryService {
  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  // Helper to get headers with Token
  private getHeaders() {
    const token = localStorage.getItem('agent_token');
    return {
      headers: new HttpHeaders({
        Authorization: `Bearer ${token}`,
      }),
    };
  }

  // 1. Agent Login
  login(credentials: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/delivery-app/login`, credentials);
  }

  requestPasswordResetLink(payload: { email: string; mobileNumber: string; panelUrl: string }): Observable<any> {
    return this.http.post(`${this.apiUrl}/delivery-app/forgot-password/request-link`, payload);
  }

  resetPasswordWithLink(payload: { token: string; newPassword: string; confirmPassword: string }): Observable<any> {
    return this.http.post(`${this.apiUrl}/delivery-app/forgot-password/reset`, payload);
  }

  // 2. Get Assigned Orders
  getMyTasks(): Observable<any> {
    return this.http.get(`${this.apiUrl}/delivery-app/my-orders`, this.getHeaders());
  }

  // 3. Start Delivery (Triggers SMS/OTP)
  startDelivery(orderId: number): Observable<any> {
    return this.http.post(
      `${this.apiUrl}/delivery-app/start-delivery`,
      { orderId },
      this.getHeaders(),
    );
  }

  completeDelivery(orderId: number, paymentMode: string) {
    return this.http.post<any>(
      `${this.apiUrl}/delivery-app/complete-delivery`,
      { orderId, paymentMode },
      this.getHeaders(),
    );
  }

  // Logout
  logout() {
    localStorage.removeItem('agent_token');
    localStorage.removeItem('agent_data');
  }

  getStats(): Observable<any> {
    return this.http.get(`${this.apiUrl}/delivery-app/stats`, this.getHeaders());
  }

  acceptAssignment(orderId: number): Observable<any> {
    return this.http.post(
      `${this.apiUrl}/delivery-app/accept-assignment`,
      { orderId },
      this.getHeaders(),
    );
  }

  rejectAssignment(orderId: number, reason: string): Observable<any> {
    return this.http.post(
      `${this.apiUrl}/delivery-app/reject-assignment`,
      { orderId, reason },
      this.getHeaders(),
    );
  }

  cancelAssignment(orderId: number, reason: string): Observable<any> {
    return this.http.post(
      `${this.apiUrl}/delivery-app/cancel-assignment`,
      { orderId, reason },
      this.getHeaders(),
    );
  }

  sendOTP(orderId: number, isResend: boolean = false) {
    return this.http.post<any>(
      `${this.apiUrl}/delivery-app/send-otp`,
      { orderId, isResend },
      this.getHeaders(),
    );
  }

  verifyOTP(orderId: number, otp: string): Observable<any> {
    return this.http.post(
      `${this.apiUrl}/delivery-app/verify-otp`,
      { orderId, otp },
      this.getHeaders(),
    );
  }

  getHistory(page: number = 1, search: string = ''): Observable<any> {
    const searchParam = search ? `&search=${encodeURIComponent(search)}` : '';
    return this.http.get(`${this.apiUrl}/delivery-app/history?page=${page}${searchParam}`, this.getHeaders());
  }

  getEarningsDetails(page: number = 1): Observable<any> {
    return this.http.get(`${this.apiUrl}/delivery-app/earnings-summary?page=${page}`, this.getHeaders());
  }

  getPageContent(key: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/admin/public/page?key=${key}&app=AGENT_APP`);
  }

  getPickupTasks(): Observable<any> {
    return this.http.get(`${this.apiUrl}/delivery-app/pickup-tasks`, this.getHeaders());
  }

  completeReversePickup(requestId: number, proofImageBase64?: string, notes: string = ''): Observable<any> {
    return this.http.post(`${this.apiUrl}/delivery-app/complete-pickup`, { 
      requestId, 
      pickupProofBase64: proofImageBase64 || null,
      qc_status: 'PASSED', 
      qc_remarks: notes || 'Item inspected and collected at doorstep' 
    }, this.getHeaders());
  }

  completeReplacementDelivery(requestId: number, otp: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/delivery-app/complete-replacement-delivery`, { requestId, otp }, this.getHeaders());
  }

  getOrderPaymentStatus(orderId: number): Observable<any> {
    return this.http.get(`${this.apiUrl}/delivery-app/orders/${orderId}/payment-status`);
  }

  getSettlementOverview(): Observable<any> {
    return this.http.get(`${this.apiUrl}/delivery-app/settlements/overview`, this.getHeaders());
  }

  requestSettlement(orderIds?: number[]): Observable<any> {
    return this.http.post(`${this.apiUrl}/delivery-app/settlements/request`, { orderIds }, this.getHeaders());
  }

  getOrderJourneyDetails(orderId: number | string): Observable<any> {
    return this.http.get(`${this.apiUrl}/delivery-app/orders/${orderId}/journey`, this.getHeaders());
  }
}

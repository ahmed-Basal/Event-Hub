import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  CheckInTicketResult,
  CheckoutSessionResult,
  MyOrderDto,
  OrderStatusResult,
} from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class PaymentsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/payments`;

  checkout(activityId: string, idempotencyKey = crypto.randomUUID()): Observable<CheckoutSessionResult> {
    return this.http
      .post<{ succeeded: boolean; data: CheckoutSessionResult }>(
        `${this.base}/checkout/${encodeURIComponent(activityId)}`,
        null,
        { headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey }) },
      )
      .pipe(map((r) => r.data));
  }

  sandboxComplete(orderId: string): Observable<unknown> {
    return this.http.post(
      `${this.base}/sandbox-complete/${encodeURIComponent(orderId)}`,
      null,
    );
  }

  getOrderStatus(orderId: string): Observable<OrderStatusResult> {
    return this.http
      .get<{ succeeded: boolean; data: OrderStatusResult }>(
        `${this.base}/orders/${encodeURIComponent(orderId)}/status`,
      )
      .pipe(map((r) => r.data));
  }

  getMyOrders(): Observable<MyOrderDto[]> {
    return this.http
      .get<ApiResponse<MyOrderDto[]>>(`${this.base}/my-orders`)
      .pipe(map((r) => r.data ?? []));
  }

  checkIn(checkInCode: string): Observable<CheckInTicketResult> {
    return this.http
      .post<ApiResponse<CheckInTicketResult>>(`${this.base}/check-in`, {
        checkInCode,
      })
      .pipe(map((r) => r.data));
  }
}

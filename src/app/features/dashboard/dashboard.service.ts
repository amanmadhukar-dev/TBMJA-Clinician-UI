import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api.model';
import { unwrap } from '../clinical-assessment/cases.service';
import {
  DashboardData,
  DashboardRequest,
  VillageOption,
  toDashboard,
  toVillages,
} from './dashboard.util';

/** Clinical Specialist dashboard (PRD 1): POST clinicalAssessment/dashboard + the village filter list. */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}clinicalAssessment/dashboard`;

  /** Indicators for a date range (both days included), optionally for one camp and one village. */
  indicators(req: DashboardRequest): Observable<DashboardData> {
    return this.http.post<ApiResponse<unknown>>(this.base, req).pipe(map(unwrap), map(toDashboard));
  }

  /** Villages of people with cases in the doctor's camps (or in `vanID`). */
  villages(vanID?: number): Observable<VillageOption[]> {
    const params: Record<string, string> = vanID === undefined ? {} : { vanID: String(vanID) };
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/villages`, { params })
      .pipe(map(unwrap), map(toVillages));
  }
}

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  GroupStats,
  PersonalStats,
  StatsPeriod,
  StatsType,
  YirYear,
  YirYears,
} from './stats-models';

const BASE = '/api/v1';

/**
 * The stats + Year in Review endpoints. Hand-written until they're in the generated client, then
 * this becomes thin calls to `Api.invoke`.
 */
@Injectable({ providedIn: 'root' })
export class StatsApi {
  private readonly http = inject(HttpClient);

  personal(period: StatsPeriod, type: StatsType): Promise<PersonalStats> {
    return this.get(`${BASE}/me/stats`, { period, type });
  }

  group(slug: string, period: StatsPeriod, type: StatsType): Promise<GroupStats> {
    return this.get(`${BASE}/groups/${encodeURIComponent(slug)}/stats`, { period, type });
  }

  years(): Promise<YirYears> {
    return this.get(`${BASE}/me/yir`);
  }

  year(year: number, group: string | null): Promise<YirYear> {
    return this.get(`${BASE}/me/yir/${year}`, group ? { group } : {});
  }

  private get<T>(url: string, params: Record<string, string> = {}): Promise<T> {
    return firstValueFrom(
      this.http.get<T>(url, { params: new HttpParams({ fromObject: params }) }),
    );
  }
}

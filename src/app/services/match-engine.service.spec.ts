import { TestBed } from '@angular/core/testing';

import { MatchEngineService } from './match-engine.service';

describe('MatchEngineService', () => {
  let service: MatchEngineService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MatchEngineService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});

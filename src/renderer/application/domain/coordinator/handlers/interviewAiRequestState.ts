export class InterviewAiRequestState {
  private activeAiRequestId = 0;

  public issueRequestId(): number {
    this.activeAiRequestId += 1;
    return this.activeAiRequestId;
  }

  public cancelActiveRequest(): void {
    this.issueRequestId();
  }

  public isRequestActive(requestId: number): boolean {
    return this.activeAiRequestId === requestId;
  }
}

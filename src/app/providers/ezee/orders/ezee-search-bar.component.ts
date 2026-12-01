import { Component, EventEmitter, Input, NO_ERRORS_SCHEMA, OnDestroy, Output } from '@angular/core';
import { NativeScriptCommonModule } from '@nativescript/angular';
import { EventData, GestureEventData, GestureEvents, GesturesObserver, GestureTypes, SearchBar, TapGestureEventData, View } from '@nativescript/core';

@Component({
  standalone: true,
  selector: 'app-ezee-search-bar',
  imports: [NativeScriptCommonModule],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <SearchBar [hint]="hint" [text]="query" backgroundColor="transparent"
      (loaded)="initialize($event.object)"
      (unloaded)="ngOnDestroy()"
      (textChange)="queryChange.emit($event.value)"
      (clear)="queryChange.emit('')"
      (submit)="dismissKeyboard($event.object)"></SearchBar>
  `,
})
export class EzeeSearchBarComponent implements OnDestroy {
  @Input() public hint = 'Search';
  @Input() public query = '';
  @Input() public dismissOnTapIn?: View;
  @Output() public readonly queryChange = new EventEmitter<string>();
  private outsideTap?: GesturesObserver;

  public initialize(searchBar: SearchBar): void {
    if (__IOS__) {
      searchBar.ios.searchBarStyle = UISearchBarStyle.Minimal;
    }
    const surface = this.dismissOnTapIn;
    if (!surface || this.outsideTap) {
      return;
    }

    this.outsideTap = new GesturesObserver(surface, (event) => {
      const tap = event as TapGestureEventData;
      const position = searchBar.getLocationRelativeTo(surface);
      const size = searchBar.getActualSize();
      if (position && size && (
        tap.getX() < position.x || tap.getX() >= position.x + size.width ||
        tap.getY() < position.y || tap.getY() >= position.y + size.height
      )) {
        this.dismissKeyboard(searchBar);
      }
    }, this);

    const allowOtherTouches = (event: EventData) => {
      const recognizer = (event as GestureEventData).ios as UIGestureRecognizer | undefined;
      if (recognizer) {
        recognizer.cancelsTouchesInView = false;
      }
    };
    if (__IOS__) {
      surface.on(GestureEvents.gestureAttached, allowOtherTouches);
    }
    this.outsideTap.observe(GestureTypes.tap);
    if (__IOS__) {
      surface.off(GestureEvents.gestureAttached, allowOtherTouches);
    }
  }

  public ngOnDestroy(): void {
    this.outsideTap?.disconnect();
    this.outsideTap = undefined;
  }

  public dismissKeyboard(searchBar: SearchBar): void {
    searchBar.dismissSoftInput();
  }
}

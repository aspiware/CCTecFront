import { Application } from '@nativescript/core';
import {
  MenuButtonBase,
  MenuButtonAction,
  MenuButtonInsets,
  optionsProperty,
  useSFIconProperty,
  sfIconNameProperty,
  showSpinnerProperty,
  isRightSideProperty,
  contentInsetsProperty,
  imageInsetsProperty,
  spinnerOffsetXProperty,
  spinnerOffsetYProperty
} from './common';

@NativeClass()
class MenuPopoverDelegate extends NSObject implements UIPopoverPresentationControllerDelegate {
  static ObjCProtocols = [UIPopoverPresentationControllerDelegate];

  adaptivePresentationStyleForPresentationControllerTraitCollection(
    _controller: UIPresentationController,
    _traits: UITraitCollection
  ): UIModalPresentationStyle {
    return UIModalPresentationStyle.None;
  }
}

export class MenuButton extends MenuButtonBase {
  private static popoverDelegate?: MenuPopoverDelegate;
  private readonly menuOpenedActionIdentifier = 'com.cctec.menu-button.opened';

  showPopup(): boolean {
    const button = this.ios as UIButton | undefined;
    if (!button?.window) {
      return false;
    }

    if (typeof button.performPrimaryAction === 'function' && button.menu) {
      button.preferredMenuElementOrder = UIContextMenuConfigurationElementOrder.Fixed;
      button.performPrimaryAction();
      return true;
    }

    return this.showActionPopover(button);
  }

  private showActionPopover(button: UIButton): boolean {
    const options = this.options ?? [];
    if (!options.length || options.some(({ children, confirm, toggle }) => children?.length || confirm || toggle)) {
      return false;
    }

    let presenter = button.window.rootViewController;
    while (presenter?.presentedViewController && !presenter.presentedViewController.beingDismissed) {
      presenter = presenter.presentedViewController;
    }
    if (!presenter) {
      return false;
    }

    const alert = UIAlertController.alertControllerWithTitleMessagePreferredStyle(null, null, UIAlertControllerStyle.ActionSheet);
    alert.modalPresentationStyle = UIModalPresentationStyle.Popover;
    const popover = alert.popoverPresentationController;
    if (!popover) {
      return false;
    }

    MenuButton.popoverDelegate ??= MenuPopoverDelegate.new() as MenuPopoverDelegate;
    popover.delegate = MenuButton.popoverDelegate;
    popover.sourceView = button;
    popover.sourceRect = button.bounds;
    popover.permittedArrowDirections = UIPopoverArrowDirection.Any;

    options.forEach((option, index) => {
      const style = option.destructive ? UIAlertActionStyle.Destructive : UIAlertActionStyle.Default;
      const action = UIAlertAction.actionWithTitleStyleHandler(option.name, style, () => {
        this.notify({ eventName: 'selected', object: this, index, path: [index] });
      });
      action.enabled = !option.disabled;
      alert.addAction(action);
    });
    alert.addAction(UIAlertAction.actionWithTitleStyleHandler('Cancel', UIAlertActionStyle.Cancel, null));
    this.notify({ eventName: 'menuOpened', object: this });
    presenter.presentViewControllerAnimatedCompletion(alert, true, null);
    return true;
  }

  [optionsProperty.setNative](value: Array<MenuButtonAction>) {
    this.resetMenu();
  }

  [useSFIconProperty.setNative](value: boolean) {
    this.useSFIcon = value;
    this.resetMenu();
  }

  [sfIconNameProperty.setNative](value: string) {
    this.sfIconName = value;
    this.resetMenu();
  }

  [showSpinnerProperty.setNative](value: boolean) {
    this.showSpinner = value;
    this.resetMenu();
  }

  [isRightSideProperty.setNative](value: boolean) {
    this.isRightSide = value;
    this.resetMenu();
  }

  [contentInsetsProperty.setNative](value: MenuButtonInsets | string) {
    this.contentInsets = value;
    this.resetMenu();
  }

  [imageInsetsProperty.setNative](value: MenuButtonInsets | string) {
    this.imageInsets = value;
    this.resetMenu();
  }

  [spinnerOffsetXProperty.setNative](value: number | string) {
    this.spinnerOffsetX = value;
    this.resetMenu();
  }

  [spinnerOffsetYProperty.setNative](value: number | string) {
    this.spinnerOffsetY = value;
    this.resetMenu();
  }

  resetMenu() {
    const options = this.options ?? [];
    const iosButton = this.ios as UIButton;
    const tintColor = this.getAdaptiveTintColor();
    const regularActions: UIMenuElement[] = [];
    const destructiveActions: UIMenuElement[] = [];

    if (this.showSpinner) {
      iosButton.setImageForState(null, UIControlState.Normal);
      iosButton.tintColor = tintColor;
      if (!this.isRightSide) {
        iosButton.translatesAutoresizingMaskIntoConstraints = false;
        iosButton.widthAnchor.constraintEqualToConstant(56).active = true;
        iosButton.heightAnchor.constraintEqualToConstant(48).active = true;
      }
      iosButton.contentVerticalAlignment = UIControlContentVerticalAlignment.Center;
      iosButton.contentHorizontalAlignment = UIControlContentHorizontalAlignment.Center;
      const existingSpinner = iosButton.viewWithTag(9999) as UIActivityIndicatorView;
      if (existingSpinner) {
        existingSpinner.stopAnimating();
        existingSpinner.removeFromSuperview();
      }

      const spinner = UIActivityIndicatorView.alloc().initWithActivityIndicatorStyle(UIActivityIndicatorViewStyle.Medium);
      spinner.tag = 9999;
      spinner.color = tintColor;
      spinner.translatesAutoresizingMaskIntoConstraints = false;
      iosButton.addSubview(spinner);
      spinner.centerXAnchor.constraintEqualToAnchorConstant(
        iosButton.centerXAnchor,
        this.resolveNumber(this.spinnerOffsetX, 0)
      ).active = true;
      spinner.centerYAnchor.constraintEqualToAnchorConstant(
        iosButton.centerYAnchor,
        this.resolveNumber(this.spinnerOffsetY, 0)
      ).active = true;
      spinner.color = tintColor;
      iosButton.setNeedsLayout();
      iosButton.layoutIfNeeded();
      setTimeout(() => {
        iosButton.setNeedsLayout();
        iosButton.layoutIfNeeded();
      }, 0);
      spinner.startAnimating();
    } else {
      const existingSpinner = iosButton.viewWithTag(9999) as UIActivityIndicatorView;
      if (existingSpinner) {
        existingSpinner.stopAnimating();
        existingSpinner.removeFromSuperview();
      }
    }

    if (this.useSFIcon && !this.showSpinner && !this.isRightSide) {
      const pointSize = this.getSymbolPointSize();
      const config = UIImageSymbolConfiguration.configurationWithPointSizeWeightScale(
        pointSize,
        UIImageSymbolWeight.Regular,
        this.getSymbolScale(pointSize)
      );
      const sfName = this.sfIconName || "ellipsis.circle";
      const image = UIImage.systemImageNamedWithConfiguration(sfName, config);
      iosButton.setImageForState(image, UIControlState.Normal);
      iosButton.tintColor = tintColor;
      iosButton.translatesAutoresizingMaskIntoConstraints = false;
      iosButton.widthAnchor.constraintEqualToConstant(56).active = true;
      iosButton.heightAnchor.constraintEqualToConstant(48).active = true;
      iosButton.contentEdgeInsets = this.resolveInsets(this.contentInsets, { top: 0, left: 0, bottom: 0, right: 0 });
      iosButton.imageEdgeInsets = this.resolveInsets(this.imageInsets, { top: -6, left: -10, bottom: 6, right: 9 });
      iosButton.contentVerticalAlignment = UIControlContentVerticalAlignment.Center;
      iosButton.contentHorizontalAlignment = UIControlContentHorizontalAlignment.Center;
      iosButton.imageView.contentMode = UIViewContentMode.ScaleAspectFit;
    } else if (this.useSFIcon && !this.showSpinner && this.isRightSide) {
      const pointSize = this.getSymbolPointSize();
      const config = UIImageSymbolConfiguration.configurationWithPointSizeWeightScale(
        pointSize,
        UIImageSymbolWeight.Regular,
        this.getSymbolScale(pointSize)
      );
      const sfName = this.sfIconName || "ellipsis.circle";
      const image = UIImage.systemImageNamedWithConfiguration(sfName, config);
      iosButton.setImageForState(image, UIControlState.Normal);
      iosButton.tintColor = tintColor;
      // iosButton.translatesAutoresizingMaskIntoConstraints = false;

      iosButton.contentEdgeInsets = this.resolveInsets(this.contentInsets, { top: 0, left: 0, bottom: 0, right: 0 });
      iosButton.imageEdgeInsets = this.resolveInsets(this.imageInsets, { top: -6, left: 0, bottom: 6, right: 0 });
      iosButton.contentVerticalAlignment = UIControlContentVerticalAlignment.Center;
      iosButton.contentHorizontalAlignment = UIControlContentHorizontalAlignment.Center;
      iosButton.imageView.contentMode = UIViewContentMode.ScaleAspectFit;
    } else {
      iosButton.setImageForState(null, UIControlState.Normal);
    }



    for (let i = 0; i < options.length; i++) {
      const option = options[i];
      const element = this.createMenuElement(iosButton, option, [i]);
      if (!element) {
        continue;
      }

      if (option.destructive && !option.children?.length) {
        destructiveActions.push(element);
      } else {
        regularActions.push(element);
      }
    }

    const rootChildren: UIMenuElement[] = [];

    if (regularActions.length > 0) {
      const regularMenu = UIMenu.menuWithTitleImageIdentifierOptionsChildren(
        '',
        null,
        null,
        UIMenuOptions.DisplayInline,
        regularActions
      );
      rootChildren.push(regularMenu);
    }

    if (destructiveActions.length > 0) {
      const destructiveMenu = UIMenu.menuWithTitleImageIdentifierOptionsChildren(
        '',
        null,
        null,
        UIMenuOptions.DisplayInline,
        destructiveActions
      );
      rootChildren.push(destructiveMenu);
    }

    if (rootChildren.length === 0) {
      iosButton.menu = null;
      iosButton.showsMenuAsPrimaryAction = false;
      this.configureMenuOpenedEvent(iosButton, false);
      return;
    }

    if (rootChildren.length === 1 && regularActions.length > 0 && destructiveActions.length === 0) {
      iosButton.menu = rootChildren[0] as UIMenu;
    } else {
      iosButton.menu = UIMenu.menuWithTitleImageIdentifierOptionsChildren(
        '',
        null,
        null,
        0 as UIMenuOptions,
        rootChildren
      );
    }
    iosButton.showsMenuAsPrimaryAction = true;
    this.configureMenuOpenedEvent(iosButton, true);
  }

  private configureMenuOpenedEvent(iosButton: UIButton, enabled: boolean): void {
    const controlEvent = UIControlEvents.MenuActionTriggered;
    if (typeof iosButton.removeActionForIdentifierForControlEvents === 'function') {
      iosButton.removeActionForIdentifierForControlEvents(
        this.menuOpenedActionIdentifier,
        controlEvent
      );
    }
    if (
      !enabled ||
      typeof UIAction === 'undefined' ||
      typeof iosButton.addActionForControlEvents !== 'function'
    ) {
      return;
    }

    const action = UIAction.actionWithTitleImageIdentifierHandler(
      '',
      null,
      this.menuOpenedActionIdentifier,
      () => {
        this.notify({ eventName: 'menuOpened', object: this });
      }
    );
    iosButton.addActionForControlEvents(action, controlEvent);
  }

  private createMenuElement(
    iosButton: UIButton,
    option: MenuButtonAction,
    path: number[]
  ): UIMenuElement | null {
    const iconImage = option.icon ? UIImage.systemImageNamed(option.icon) : null;

    if (option.children?.length) {
      const children = option.children
        .map((child, index) => this.createMenuElement(iosButton, child, [...path, index]))
        .filter((child): child is UIMenuElement => !!child);

      const submenu = UIMenu.menuWithTitleImageIdentifierOptionsChildren(
        option.name,
        iconImage,
        null,
        0 as UIMenuOptions,
        children
      );

      return submenu;
    }

    const action = UIAction.actionWithTitleImageIdentifierHandler(
      option.name,
      iconImage,
      null,
      () => {
        if (option.confirm) {
          this.showConfirmSheet(iosButton, option, path);
        } else {
          this.notify({
            eventName: 'selected',
            object: this,
            index: path[0],
            path,
          });
        }
      }
    );

    let attributes = 0 as UIMenuElementAttributes;
    if (option.disabled) {
      attributes = (attributes | UIMenuElementAttributes.Disabled) as UIMenuElementAttributes;
    }
    if (option.destructive) {
      attributes = (attributes | UIMenuElementAttributes.Destructive) as UIMenuElementAttributes;
    }
    if (attributes) {
      action.attributes = attributes;
    }
    if (option.toggle) {
      action.state = option.checked ? UIMenuElementState.On : UIMenuElementState.Off;
    }

    return action;
  }

  private resolveInsets(
    value: MenuButtonInsets | string | undefined,
    fallback: MenuButtonInsets
  ): UIEdgeInsets {
    if (!value) {
      return fallback;
    }

    if (typeof value === 'string') {
      const parts = value.split(',').map((v) => Number(v.trim()));
      if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
        return {
          top: parts[0],
          left: parts[1],
          bottom: parts[2],
          right: parts[3],
        };
      }
      return fallback;
    }

    return {
      top: Number.isFinite(value.top) ? value.top : fallback.top,
      left: Number.isFinite(value.left) ? value.left : fallback.left,
      bottom: Number.isFinite(value.bottom) ? value.bottom : fallback.bottom,
      right: Number.isFinite(value.right) ? value.right : fallback.right,
    };
  }

  private resolveNumber(value: number | string | undefined, fallback: number): number {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string') {
      const n = Number(value.trim());
      if (Number.isFinite(n)) {
        return n;
      }
    }
    return fallback;
  }

  private getSymbolPointSize(): number {
    const raw = (this.style as any)?.fontSize;
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      return raw;
    }
    if (typeof raw === 'string') {
      const parsed = Number.parseFloat(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return 18;
  }

  private getSymbolScale(pointSize: number): UIImageSymbolScale {
    return pointSize >= 20 ? UIImageSymbolScale.Large : UIImageSymbolScale.Medium;
  }

  private getAdaptiveTintColor(): UIColor {
    if (UIColor.labelColor) {
      return UIColor.labelColor;
    }
    return UIColor.blackColor;
  }

  private showConfirmSheet(iosButton: UIButton, option: MenuButtonAction, path: number[]) {
    const confirmConfig =
      typeof option.confirm === 'object' ? option.confirm : {};
    const confirmText = confirmConfig.confirmText || option.name;
    const cancelText = confirmConfig.cancelText || 'Cancel';
    const confirmTitle = confirmConfig.title || option.name;
    const confirmMessage = confirmConfig.message || null;
    const presentation = confirmConfig.presentation || 'anchor';

    const alertStyle =
      presentation === 'center'
        ? UIAlertControllerStyle.Alert
        : UIAlertControllerStyle.ActionSheet;
    const alert = UIAlertController.alertControllerWithTitleMessagePreferredStyle(
      confirmTitle,
      confirmMessage,
      alertStyle
    );

    const confirmStyle = option.destructive
      ? UIAlertActionStyle.Destructive
      : UIAlertActionStyle.Default;

    alert.addAction(
      UIAlertAction.actionWithTitleStyleHandler(confirmText, confirmStyle, () => {
        this.notify({
          eventName: 'selected',
          object: this,
          index: path[0],
          path,
        });
      })
    );

    alert.addAction(
      UIAlertAction.actionWithTitleStyleHandler(cancelText, UIAlertActionStyle.Cancel, null)
    );

    let viewController = Application.ios?.rootController;
    while (
      viewController &&
      viewController.presentedViewController &&
      !viewController.presentedViewController.beingDismissed
    ) {
      viewController = viewController.presentedViewController;
    }

    if (!viewController) {
      return;
    }

    const isPad =
      UIDevice.currentDevice.userInterfaceIdiom === UIUserInterfaceIdiom.Pad;
    const popover = alert.popoverPresentationController;
    // Only configure popover for ActionSheet on iPad.
    if (alertStyle === UIAlertControllerStyle.ActionSheet && popover) {
      // If presentation is anchor, always anchor to the button (even on iPhone)
      // Otherwise, only configure popover on iPad.
      if (presentation === 'anchor' || isPad) {
        if (presentation === 'center' || !iosButton) {
          popover.sourceView = viewController.view;
          popover.sourceRect = CGRectMake(
            viewController.view.bounds.size.width / 2.0,
            viewController.view.bounds.size.height / 2.0,
            1.0,
            1.0
          );
        } else {
          popover.sourceView = iosButton;
          popover.sourceRect = iosButton.bounds;
        }
        popover.permittedArrowDirections = UIPopoverArrowDirection.Any;
      }
    }

    viewController.presentViewControllerAnimatedCompletion(alert, true, null);
  }
}

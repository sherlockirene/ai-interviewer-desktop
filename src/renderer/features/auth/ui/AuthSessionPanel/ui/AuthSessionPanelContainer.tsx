import {
  AuthSessionPanelView,
  type AuthSessionPanelProps,
} from './AuthSessionPanelView';

// AuthSessionPanelContainer composes and renders the auth session panel view.
export const AuthSessionPanelContainer = (props: AuthSessionPanelProps) => {
  return <AuthSessionPanelView {...props} />;
};

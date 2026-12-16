export interface AvatarCard {
  avatarUrl: string;
  name: string;
  className: string;
  onClickFun?: () => void;
}
const handleClick = () => {
  alert('click');
};
export const AvatarCard = ({
  avatarUrl,
  name,
  className,
  onClickFun = handleClick,
}: AvatarCard) => {
  return (
    <button
      className={`flex items-center justify-start p-2 shadow-lg w-full max-w-full ${className}`}
      onClick={onClickFun}
    >
      <img
        src={avatarUrl}
        alt={name}
        className="w-10 h-10 rounded-full object-cover"
      />
      <div className="flex-1 text-left min-w-0 ml-2 truncate font-bold">
        {name}
      </div>
    </button>
  );
};
